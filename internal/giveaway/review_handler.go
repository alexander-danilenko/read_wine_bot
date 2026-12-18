package giveaway

import (
	"context"
	"log/slog"

	"github.com/go-telegram/bot"
	"github.com/go-telegram/bot/models"

	"github.com/alexander-danilenko/read_wine_bot/internal/i18n"
)

// CreatorLanguages reads the language a creator chose in the bot. *user.Store implements it.
type CreatorLanguages interface {
	Language(ctx context.Context, telegramID int64) (string, error)
}

// Sender sends the one message with buttons in a user's private chat. *keyboard.Tracker
// implements it.
type Sender interface {
	SendHTML(
		ctx context.Context,
		b *bot.Bot,
		userID int64,
		text string,
		rows [][]models.InlineKeyboardButton,
	)
}

// ResultsReader reads the current winners of a drawn giveaway. *Store implements it.
type ResultsReader interface {
	Results(ctx context.Context, id uint) (Results, error)
}

// ReviewNotifier tells a drawn giveaway's creator that its results wait for review: it lists
// the winners, ready to forward to partners, with a reroll button each.
type ReviewNotifier struct {
	creators CreatorLanguages
	results  ResultsReader
	screen   resultsScreen
	kb       Sender
	log      *slog.Logger
}

// NewReviewNotifier returns a ReviewNotifier.
func NewReviewNotifier(
	creators CreatorLanguages, results ResultsReader, texts *i18n.Catalog, kb Sender,
	log *slog.Logger,
) *ReviewNotifier {
	return &ReviewNotifier{
		creators: creators,
		results:  results,
		screen:   resultsScreen{texts: texts},
		kb:       kb,
		log:      log,
	}
}

// SendReview sends the creator of g, in the language they chose or else g's, the winners of g
// with a reroll button each. Any current admin of the channel can review them in the app; the
// creator is the one the bot tells. When the winners cannot be read, the message goes without
// them, so the creator still learns the results wait.
func (n *ReviewNotifier) SendReview(ctx context.Context, b *bot.Bot, g Giveaway) {
	lang := creatorLanguage(ctx, n.creators, n.log, g.CreatedBy, g.Language)

	res, err := n.results.Results(ctx, g.ID)
	if err != nil {
		n.log.ErrorContext(ctx, "read results for the creator", "giveaway_id", g.ID, "error", err)
	}

	text, rows := n.screen.list(lang, g, channelOf(ctx, BotAPI{b: b}, n.log, g.ChatID), res)
	n.kb.SendHTML(ctx, b, g.CreatedBy, text, rows)
}
