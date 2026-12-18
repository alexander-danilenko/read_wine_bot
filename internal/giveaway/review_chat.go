package giveaway

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/go-telegram/bot"
	"github.com/go-telegram/bot/models"

	"github.com/alexander-danilenko/read_wine_bot/internal/i18n"
)

// ResultsCallbackPrefix starts the callback data of every button under the post-draw message.
// It overlaps no other prefix.
const ResultsCallbackPrefix = "results:"

// The actions of the buttons under the post-draw message.
const (
	tapAsk = "ask" // a winner's reroll button: asks to confirm
	tapOK  = "ok"  // confirms the reroll
	tapNo  = "no"  // cancels it
)

// confirmDelay is how long a reroll confirmation ignores taps. The edit that shows it moves the
// buttons, so only time keeps a double tap on a reroll button from confirming it.
const confirmDelay = 2 * time.Second

// Reroll buttons sit two to a row, so a long list of winners keeps a short keyboard, and a
// name on a button is cut to fit half a row.
const (
	rerollsPerRow    = 2
	rerollLabelWidth = 24
)

// resultsTap is the callback data of a button under the post-draw message. rerolled is the
// rerolled-out count of the results the button was drawn for: a different count means the
// winners changed since.
type resultsTap struct {
	action   string
	id       uint
	winner   int64
	rerolled int
	shown    int64 // when the confirmation was drawn, in Unix seconds; set for tapOK only
}

func (t resultsTap) data() string {
	s := ResultsCallbackPrefix + t.action + ":" + strconv.FormatUint(uint64(t.id), 10) + ":" +
		strconv.FormatInt(t.winner, 10) + ":" + strconv.Itoa(t.rerolled)
	if t.action == tapOK {
		s += ":" + strconv.FormatInt(t.shown, 10)
	}

	return s
}

// parseResultsTap reads callback data that data() made. Anything else, such as a button from an
// older version, is rejected.
func parseResultsTap(data string) (resultsTap, bool) {
	rest, ok := strings.CutPrefix(data, ResultsCallbackPrefix)
	if !ok {
		return resultsTap{}, false
	}

	f := strings.Split(rest, ":")

	want := 4
	if f[0] == tapOK {
		want = 5
	}

	if len(f) != want || (f[0] != tapAsk && f[0] != tapOK && f[0] != tapNo) {
		return resultsTap{}, false
	}

	t, ok := parseTapNumbers(f[1:], f[0] == tapOK)
	t.action = f[0]

	return t, ok
}

// parseTapNumbers reads the giveaway ID, winner ID, rerolled-out count and, for a confirmation,
// the time it was drawn. Each must be a decimal in range.
func parseTapNumbers(f []string, confirmation bool) (resultsTap, bool) {
	id, err := strconv.ParseUint(f[0], 10, 32)
	if err != nil || id == 0 {
		return resultsTap{}, false
	}

	winner, err := strconv.ParseInt(f[1], 10, 64)
	if err != nil || winner <= 0 {
		return resultsTap{}, false
	}

	rerolled, err := strconv.Atoi(f[2])
	if err != nil || rerolled < 0 {
		return resultsTap{}, false
	}

	t := resultsTap{id: uint(id), winner: winner, rerolled: rerolled}
	if confirmation {
		if t.shown, err = strconv.ParseInt(f[3], 10, 64); err != nil || t.shown <= 0 {
			return resultsTap{}, false
		}
	}

	return t, true
}

// resultsScreen draws the post-draw message in the creator's chat.
type resultsScreen struct {
	texts  *i18n.Catalog
	appURL string
}

// list returns the message while the results wait for review: the winners linked by Telegram
// ID, the button that opens the review, and a reroll button per winner, two to a row.
func (s resultsScreen) list(
	lang string, g Giveaway, res Results,
) (string, [][]models.InlineKeyboardButton) {
	text := s.withWinners(s.texts.Text(lang, i18n.ReviewReady, postLink(g.ChatID, g.MessageID)), res)
	rows := [][]models.InlineKeyboardButton{{s.openApp(lang, g)}}

	rerolls := make([]models.InlineKeyboardButton, 0, len(res.Winners))
	for _, w := range res.Winners {
		rerolls = append(rerolls, models.InlineKeyboardButton{
			Text: s.texts.Text(lang, i18n.ReviewRerollButton,
				shorten(displayName(w.User), rerollLabelWidth)),
			CallbackData: resultsTap{
				action: tapAsk, id: g.ID, winner: w.TelegramID, rerolled: res.Rerolled,
			}.data(),
		})
	}

	for row := range slices.Chunk(rerolls, rerollsPerRow) {
		rows = append(rows, row)
	}

	return text, rows
}

// confirm returns the message that asks to confirm the reroll of winner w, drawn at now. Cancel
// comes first, so a stray tap is more likely to cancel than to reroll.
func (s resultsScreen) confirm(
	lang string, g Giveaway, res Results, w Winner, now time.Time,
) (string, [][]models.InlineKeyboardButton) {
	tap := resultsTap{id: g.ID, winner: w.TelegramID, rerolled: res.Rerolled}
	ok, no := tap, tap
	ok.action, ok.shown = tapOK, now.Unix()
	no.action = tapNo

	return s.texts.Text(lang, i18n.ReviewRerollConfirm, idLink(w.User, maxMessageLen)),
		[][]models.InlineKeyboardButton{
			{{Text: s.texts.Text(lang, i18n.ReviewRerollCancel), CallbackData: no.data()}},
			{{Text: s.texts.Text(lang, i18n.ReviewRerollOK), CallbackData: ok.data()}},
			{s.openApp(lang, g)},
		}
}

// final returns the message once the results are published or closed: the winners, no buttons.
func (s resultsScreen) final(lang string, g Giveaway, res Results) string {
	return s.withWinners(
		s.texts.Text(lang, i18n.ReviewWinnersList, postLink(g.ChatID, g.MessageID)), res)
}

// withWinners adds one line per winner under header, linked by Telegram ID. Names are shortened
// so the whole text fits one message: a split would leave the buttons under its last part only.
func (s resultsScreen) withWinners(header string, res Results) string {
	if len(res.Winners) == 0 {
		return header
	}

	// The header's markup counts as visible too: overcounting only shortens names more.
	room := maxMessageLen - utf16Len(header) - len("\n")
	width := room/len(res.Winners) - len("\n") - utf16Len(winnerBullet)

	var b strings.Builder

	b.WriteString(header)
	b.WriteString("\n")

	for _, w := range res.Winners {
		b.WriteString("\n" + winnerBullet + idLink(w.User, width))
	}

	return b.String()
}

func (s resultsScreen) openApp(lang string, g Giveaway) models.InlineKeyboardButton {
	return models.InlineKeyboardButton{
		Text:   s.texts.Text(lang, i18n.ReviewOpenApp),
		WebApp: &models.WebAppInfo{URL: ReviewAppURL(s.appURL, g.ID)},
	}
}

// ResultsTelegram is what a tap under the post-draw message needs from Telegram.
type ResultsTelegram interface {
	ReviewTelegram
	// Answer answers callback query queryID: text as a toast, or as an alert the user closes;
	// "" shows nothing.
	Answer(ctx context.Context, queryID, text string, alert bool)
	// Show edits message messageID in userID's chat into text with rows. It stays the chat's
	// message with buttons.
	Show(
		ctx context.Context, userID int64, messageID int, text string,
		rows [][]models.InlineKeyboardButton,
	)
	// Settle edits message messageID into text without buttons, then stops treating it as the
	// chat's message with buttons, so it stays as history.
	Settle(ctx context.Context, userID int64, messageID int, text string)
}

// MessageKeyboard keeps one message with buttons per private chat. *keyboard.Tracker
// implements it.
type MessageKeyboard interface {
	ReplaceHTML(
		ctx context.Context, b *bot.Bot, userID int64, messageID int, text string,
		rows [][]models.InlineKeyboardButton,
	)
	SettleHTML(ctx context.Context, b *bot.Bot, userID int64, messageID int, text string)
}

// ResultsChat handles taps on the buttons under the post-draw message. It asks to confirm a
// reroll, rerolls through the Reviewer, so the Mini App's rules apply, and keeps the message in
// step with the results.
type ResultsChat struct {
	reviewer *Reviewer
	users    CreatorLanguages
	screen   resultsScreen
	now      func() time.Time
}

// NewResultsChat returns the chat side of results review. Its app button opens the Mini App at
// appURL.
func NewResultsChat(reviewer *Reviewer, users CreatorLanguages, appURL string) *ResultsChat {
	return &ResultsChat{
		reviewer: reviewer,
		users:    users,
		screen:   resultsScreen{texts: reviewer.texts, appURL: appURL},
		now:      reviewer.now,
	}
}

// Handler returns the handler for taps whose data starts with ResultsCallbackPrefix. kb keeps
// the message the one with buttons in the chat.
func (c *ResultsChat) Handler(kb MessageKeyboard) bot.HandlerFunc {
	return func(ctx context.Context, b *bot.Bot, update *models.Update) {
		q := update.CallbackQuery
		if q == nil {
			return
		}

		messageID := 0
		if q.Message.Message != nil {
			messageID = q.Message.Message.ID
		}

		tg := resultsBot{b: b, kb: kb, log: c.reviewer.log}
		c.tap(ctx, tg, q.From.ID, messageID, q.ID, q.Data)
	}
}

// tap handles one tap by userID on message messageID of their chat. Every path answers the
// callback query once.
func (c *ResultsChat) tap(
	ctx context.Context, tg ResultsTelegram, userID int64, messageID int, queryID, data string,
) {
	t, ok := parseResultsTap(data)
	if !ok || messageID == 0 {
		tg.Answer(ctx, queryID, "", false)

		return
	}

	g, res, err := c.read(ctx, t.id)
	if err != nil {
		c.answerErr(ctx, tg, userID, t.id, queryID, err)

		return
	}

	lang := creatorLanguage(ctx, c.users, c.reviewer.log, userID, g.Language)

	switch {
	case !g.ResultsPending:
		tg.Settle(ctx, userID, messageID, c.screen.final(lang, g, res))
		tg.Answer(ctx, queryID, "", false)
	case res.Rerolled != t.rerolled:
		c.show(ctx, tg, userID, messageID, lang, g, res)
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewChanged), false)
	case t.action == tapNo:
		c.show(ctx, tg, userID, messageID, lang, g, res)
		tg.Answer(ctx, queryID, "", false)
	case t.action == tapAsk:
		c.ask(ctx, tg, userID, messageID, queryID, lang, g, res, t.winner)
	case c.now().Before(time.Unix(t.shown, 0).Add(confirmDelay)):
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewRerollWait), false)
	default:
		c.reroll(ctx, tg, userID, messageID, queryID, lang, t)
	}
}

func (c *ResultsChat) ask(
	ctx context.Context, tg ResultsTelegram, userID int64, messageID int, queryID, lang string,
	g Giveaway, res Results, out int64,
) {
	w, ok := winner(res, out)
	if !ok {
		c.show(ctx, tg, userID, messageID, lang, g, res)
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewChanged), false)

		return
	}

	text, rows := c.screen.confirm(lang, g, res, w, c.now())
	tg.Show(ctx, userID, messageID, text, rows)
	tg.Answer(ctx, queryID, "", false)
}

func (c *ResultsChat) reroll(
	ctx context.Context, tg ResultsTelegram, userID int64, messageID int, queryID, lang string,
	t resultsTap,
) {
	reply := c.reviewer.Reroll(ctx, tg, userID, t.id, t.winner)

	switch {
	case reply.ReadOnly:
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewReadOnly), true)
	case reply.Stale:
		// Another admin got there first: show what the results are now.
		g, res, err := c.read(ctx, t.id)
		if err != nil {
			c.answerErr(ctx, tg, userID, t.id, queryID, err)

			return
		}

		if g.ResultsPending {
			c.show(ctx, tg, userID, messageID, lang, g, res)
		} else {
			tg.Settle(ctx, userID, messageID, c.screen.final(lang, g, res))
		}

		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewChanged), false)
	case reply.Notice != "":
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, reply.Notice), true)
	default:
		c.show(ctx, tg, userID, messageID, lang, reply.Giveaway, reply.Results)
		tg.Answer(ctx, queryID, c.screen.texts.Text(lang, i18n.ReviewRerolled), false)
	}
}

func (c *ResultsChat) show(
	ctx context.Context, tg ResultsTelegram, userID int64, messageID int, lang string,
	g Giveaway, res Results,
) {
	text, rows := c.screen.list(lang, g, res)
	tg.Show(ctx, userID, messageID, text, rows)
}

// read returns giveaway id of the primary channel and its results.
func (c *ResultsChat) read(ctx context.Context, id uint) (Giveaway, Results, error) {
	g, err := c.reviewer.store.ByID(ctx, id)
	if err != nil {
		return Giveaway{}, Results{}, err //nolint:wrapcheck // answerErr logs it with the ID
	}

	if g.ChatID != c.reviewer.primary {
		return Giveaway{}, Results{}, ErrNotFound
	}

	res, err := c.reviewer.store.Results(ctx, id)

	return g, res, err //nolint:wrapcheck // answerErr logs it with the ID
}

// answerErr answers a tap whose giveaway could not be read: silently when it is gone, with an
// alert otherwise.
func (c *ResultsChat) answerErr(
	ctx context.Context, tg ResultsTelegram, userID int64, id uint, queryID string, err error,
) {
	if errors.Is(err, ErrNotFound) {
		tg.Answer(ctx, queryID, "", false)

		return
	}

	c.reviewer.log.ErrorContext(ctx, "read giveaway for a results tap",
		"user_id", userID, "giveaway_id", id, "error", err)
	tg.Answer(ctx, queryID, c.screen.texts.Text(i18n.DefaultLang, i18n.EditFailed), true)
}

// creatorLanguage returns the language userID chose in the bot, or fallback when they chose
// none or it cannot be read.
func creatorLanguage(
	ctx context.Context, users CreatorLanguages, log *slog.Logger, userID int64, fallback string,
) string {
	saved, err := users.Language(ctx, userID)
	if err != nil {
		log.WarnContext(ctx, "read creator's language", "user_id", userID, "error", err)

		return fallback
	}

	if saved == "" {
		return fallback
	}

	return saved
}

// resultsBot is the ResultsTelegram of a real tap: the bot answers, and the keyboard tracker
// edits the message.
type resultsBot struct {
	BotAPI

	kb  MessageKeyboard
	log *slog.Logger
}

func (r resultsBot) Answer(ctx context.Context, queryID, text string, alert bool) {
	_, err := r.b.AnswerCallbackQuery(ctx, &bot.AnswerCallbackQueryParams{
		CallbackQueryID: queryID,
		Text:            text,
		ShowAlert:       alert,
	})
	if err != nil {
		r.log.ErrorContext(ctx, "answer results button", "error", err)
	}
}

func (r resultsBot) Show(
	ctx context.Context, userID int64, messageID int, text string,
	rows [][]models.InlineKeyboardButton,
) {
	r.kb.ReplaceHTML(ctx, r.b, userID, messageID, text, rows)
}

func (r resultsBot) Settle(ctx context.Context, userID int64, messageID int, text string) {
	r.kb.SettleHTML(ctx, r.b, userID, messageID, text)
}
