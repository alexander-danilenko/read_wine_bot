package giveaway

import (
	"context"
	"html"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"
	"unicode/utf16"

	"github.com/go-telegram/bot/models"

	"github.com/alexander-danilenko/read_wine_bot/internal/i18n"
	"github.com/alexander-danilenko/read_wine_bot/internal/user"
)

const chatMessage = 55 // the post-draw message in the creator's chat

// shown is the message the fake chat shows after a tap.
type shown struct {
	text  string
	rows  [][]models.InlineKeyboardButton
	final bool // edited into a notice without buttons and no longer tracked
}

// fakeResultsChat records what a tap answers and how it changes the post-draw message.
type fakeResultsChat struct {
	*fakeReviewTelegram

	answers []answer
	shows   []shown
}

type answer struct {
	text  string
	alert bool
}

func (f *fakeResultsChat) Answer(_ context.Context, _, text string, alert bool) {
	f.answers = append(f.answers, answer{text, alert})
}

func (f *fakeResultsChat) Show(
	_ context.Context, _ int64, messageID int, text string, rows [][]models.InlineKeyboardButton,
) {
	if messageID != chatMessage {
		panic("edited another message")
	}

	f.shows = append(f.shows, shown{text: text, rows: rows})
}

func (f *fakeResultsChat) Settle(_ context.Context, _ int64, messageID int, text string) {
	if messageID != chatMessage {
		panic("settled another message")
	}

	f.shows = append(f.shows, shown{text: text, final: true})
}

func (f *fakeResultsChat) last(t *testing.T) shown {
	t.Helper()

	if len(f.shows) == 0 {
		t.Fatal("the message was not changed")
	}

	return f.shows[len(f.shows)-1]
}

// resultsChatSetup is a drawn giveaway, its creator's chat and a clock the test moves.
type resultsChatSetup struct {
	store *fakeReviewStore
	tg    *fakeResultsChat
	chat  *ResultsChat
	texts *i18n.Catalog
	now   time.Time
}

func newResultsChatSetup(t *testing.T, winners []user.User, others ...user.User) *resultsChatSetup {
	t.Helper()

	store := newFakeReviewStore()
	store.drawn(winners, others...)

	texts, err := i18n.Load()
	if err != nil {
		t.Fatal(err)
	}

	s := &resultsChatSetup{
		store: store,
		tg:    &fakeResultsChat{fakeReviewTelegram: newAdmins()},
		texts: texts,
		now:   time.Date(2026, 12, 18, 12, 0, 0, 0, time.UTC),
	}
	s.chat = NewResultsChat(newTestReviewer(t, store), noLanguages{}, "https://bot.example/app")
	s.chat.now = func() time.Time { return s.now }

	return s
}

// noLanguages is a user store where nobody chose a language.
type noLanguages struct{}

func (noLanguages) Language(context.Context, int64) (string, error) { return "", nil }

// tap taps the button with data as the creator, after the clock moves by wait.
func (s *resultsChatSetup) tap(t *testing.T, data string, wait time.Duration) {
	t.Helper()

	s.now = s.now.Add(wait)
	answers := len(s.tg.answers)
	s.chat.tap(t.Context(), s.tg, creatorID, chatMessage, "q", data)

	if len(s.tg.answers) != answers+1 {
		t.Fatalf("tap %q answered %d times, want once", data, len(s.tg.answers)-answers)
	}
}

func (s *resultsChatSetup) results(t *testing.T) Results {
	t.Helper()

	res, err := s.store.Results(t.Context(), reviewID)
	if err != nil {
		t.Fatal(err)
	}

	return res
}

// button returns the callback data of the button whose text contains label in rows.
func button(t *testing.T, rows [][]models.InlineKeyboardButton, label string) string {
	t.Helper()

	for _, row := range rows {
		for _, b := range row {
			if strings.Contains(b.Text, label) {
				return b.CallbackData
			}
		}
	}

	t.Fatalf("no button %q in %v", label, rows)

	return ""
}

func (s *resultsChatSetup) list(t *testing.T) (string, [][]models.InlineKeyboardButton) {
	t.Helper()

	g, err := s.store.ByID(t.Context(), reviewID)
	if err != nil {
		t.Fatal(err)
	}

	return s.chat.screen.list("en", g, s.results(t))
}

func TestResultsListLinksEveryWinnerWithAButton(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann(), bob(), cid()})

	text, rows := s.list(t)

	for _, w := range []user.User{ann(), bob(), cid()} {
		link := `<a href="tg://user?id=` + strconv.FormatInt(w.TelegramID, 10) + `">` + w.FirstName + "</a>"
		if !strings.Contains(text, link) {
			t.Errorf("text lacks %s:\n%s", link, text)
		}
	}

	if strings.Index(text, "Ann") > strings.Index(text, "Bob") ||
		strings.Index(text, "Bob") > strings.Index(text, "Cid") {
		t.Errorf("winners are not in place order:\n%s", text)
	}

	if len(rows) != 3 || len(rows[0]) != 1 || rows[0][0].WebApp == nil ||
		len(rows[1]) != 2 || len(rows[2]) != 1 {
		t.Fatalf("rows = %+v, want the app button alone, then reroll buttons two per row", rows)
	}

	if rows[1][0].Text != "🔄 Ann" || rows[1][1].Text != "🔄 Bob" || rows[2][0].Text != "🔄 Cid" {
		t.Errorf("reroll buttons = %q %q %q", rows[1][0].Text, rows[1][1].Text, rows[2][0].Text)
	}
}

func TestResultsListEscapesNames(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{named(9, "<b>&Co")})

	text, rows := s.list(t)

	if !strings.Contains(text, "&lt;b&gt;&amp;Co") || strings.Contains(text, "<b>") {
		t.Errorf("name not escaped in %s", text)
	}

	if rows[1][0].Text != "🔄 <b>&Co" {
		t.Errorf("button = %q, want the plain name", rows[1][0].Text)
	}
}

func TestResultsListFitsOneMessageAtMostWinners(t *testing.T) {
	long := strings.Repeat("Ї", 64)

	winners := make([]user.User, 0, maxWinners)
	for i := range int64(maxWinners) {
		winners = append(winners, named(1_000_000_000_000+i, long))
	}

	s := newResultsChatSetup(t, winners)

	text, rows := s.list(t)

	visible := html.UnescapeString(regexp.MustCompile(`</?a[^>]*>`).ReplaceAllString(text, ""))
	if n := len(utf16.Encode([]rune(visible))); n > maxMessageLen {
		t.Errorf("message is %d UTF-16 units, over Telegram's %d", n, maxMessageLen)
	}

	buttons := 0
	for _, row := range rows {
		buttons += len(row)
	}

	if buttons != maxWinners+1 {
		t.Errorf("%d buttons, want a reroll button per winner and the app button", buttons)
	}

	for _, row := range rows {
		for _, b := range row {
			if len(b.CallbackData) > 64 {
				t.Errorf("callback data %q is over 64 bytes", b.CallbackData)
			}
		}
	}
}

func TestResultsTapDataRoundTrips(t *testing.T) {
	for _, tap := range []resultsTap{
		{action: tapAsk, id: 4_000_000_000, winner: 9_999_999_999_999, rerolled: 999},
		{action: tapNo, id: 1, winner: 1, rerolled: 0},
		{action: tapOK, id: 4_000_000_000, winner: 9_999_999_999_999, rerolled: 999, shown: 1_800_000_000},
	} {
		data := tap.data()
		if len(data) > 64 {
			t.Errorf("%q is over 64 bytes", data)
		}

		if got, ok := parseResultsTap(data); !ok || got != tap {
			t.Errorf("parse(%q) = %+v, %v; want %+v", data, got, ok, tap)
		}
	}
}

func TestResultsTapRejectsMalformedData(t *testing.T) {
	for _, data := range []string{
		"results:ask:1:2",
		"results:ask:1:2:0:5",
		"results:ok:1:2:0",
		"results:ask:x:2:0",
		"results:ask:0:2:0",
		"results:ask:1:-2:0",
		"results:ask:1:2:-1",
		"results:zap:1:2:0",
		"giveaway:join",
		"",
	} {
		if _, ok := parseResultsTap(data); ok {
			t.Errorf("parse(%q) accepted malformed data", data)
		}
	}
}

func TestRerollFromChatAsksThenRerolls(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann(), bob()}, cid())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)

	confirm := s.tg.last(t)
	if !strings.Contains(confirm.text, "Ann") || len(confirm.rows) != 3 ||
		!strings.Contains(confirm.rows[0][0].Text, "Cancel") ||
		!strings.Contains(confirm.rows[1][0].Text, "Reroll") || confirm.rows[2][0].WebApp == nil {
		t.Fatalf("confirmation = %+v, want Cancel, then Reroll, then the app button", confirm)
	}

	s.tap(t, button(t, confirm.rows, "Reroll"), 3*time.Second)

	if got := winnerIDs(t, s.store); got[1] != cid().TelegramID || got[2] != bob().TelegramID {
		t.Fatalf("winners = %v, want Cid in Ann's place", got)
	}

	after := s.tg.last(t)
	if !strings.Contains(after.text, "Cid") || strings.Contains(after.text, "Ann") {
		t.Errorf("message after reroll:\n%s", after.text)
	}

	if a := s.tg.answers[len(s.tg.answers)-1]; a.text != s.texts.Text("en", i18n.ReviewRerolled) {
		t.Errorf("answer = %+v, want the rerolled toast", a)
	}
}

// Covers AE1.
func TestDoubleTapOnRerollRerollsNothing(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	s.tap(t, button(t, rows, "Ann"), 0)

	if got := winnerIDs(t, s.store); got[1] != ann().TelegramID {
		t.Fatalf("winners = %v, want Ann still", got)
	}
}

func TestConfirmTooSoonRerollsNothing(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	ok := button(t, s.tg.last(t).rows, "Reroll")

	s.tap(t, ok, time.Second)

	if got := winnerIDs(t, s.store); got[1] != ann().TelegramID {
		t.Fatalf("winners = %v, want Ann still", got)
	}

	if a := s.tg.answers[len(s.tg.answers)-1]; a.text != s.texts.Text("en", i18n.ReviewRerollWait) || a.alert {
		t.Errorf("answer = %+v, want the wait toast", a)
	}

	s.tap(t, ok, 2*time.Second)

	if got := winnerIDs(t, s.store); got[1] != bob().TelegramID {
		t.Errorf("winners = %v, want Bob after a deliberate second tap", got)
	}
}

// Covers AE2.
func TestUsedConfirmationRerollsNothing(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob(), cid())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	ok := button(t, s.tg.last(t).rows, "Reroll")
	s.tap(t, ok, 3*time.Second)
	s.tap(t, ok, 3*time.Second)

	if got := winnerIDs(t, s.store); got[1] != bob().TelegramID {
		t.Fatalf("winners = %v, want only the first confirmation to reroll", got)
	}

	if !strings.Contains(s.tg.last(t).text, "Bob") {
		t.Errorf("message = %s, want the current winners", s.tg.last(t).text)
	}
}

func TestCancelShowsTheListAgain(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	s.tap(t, button(t, s.tg.last(t).rows, "Cancel"), 0)

	if got := winnerIDs(t, s.store); got[1] != ann().TelegramID {
		t.Fatalf("winners = %v, want Ann still", got)
	}

	if text, _ := s.list(t); s.tg.last(t).text != text {
		t.Errorf("message after cancel = %s, want the list", s.tg.last(t).text)
	}
}

// Covers AE3.
func TestTapAfterRerollInTheAppRefreshes(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	_, rows := s.list(t)

	if reply := s.chat.reviewer.Reroll(t.Context(), s.tg, otherAdmin, reviewID, ann().TelegramID); reply.Stale {
		t.Fatal("the app's reroll was stale")
	}

	s.tap(t, button(t, rows, "Ann"), 0)

	if got := winnerIDs(t, s.store); got[1] != bob().TelegramID {
		t.Fatalf("winners = %v, want Bob from the app's reroll only", got)
	}

	if last := s.tg.last(t); !strings.Contains(last.text, "Bob") || strings.Contains(last.text, "Reroll Ann") {
		t.Errorf("message = %s, want the current list", last.text)
	}

	if a := s.tg.answers[len(s.tg.answers)-1]; a.text != s.texts.Text("en", i18n.ReviewChanged) {
		t.Errorf("answer = %+v, want the changed toast", a)
	}
}

// Covers AE4.
func TestTapAfterPublishShowsFinalList(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	_, rows := s.list(t)
	s.chat.reviewer.Publish(t.Context(), s.tg, creatorID, reviewID, 0)
	s.tap(t, button(t, rows, "Ann"), 0)

	last := s.tg.last(t)
	if !last.final || !strings.Contains(last.text, "Ann") {
		t.Fatalf("message = %+v, want the final list without buttons", last)
	}

	if got := winnerIDs(t, s.store); got[1] != ann().TelegramID {
		t.Errorf("winners = %v, want Ann still", got)
	}
}

// Covers AE5.
func TestReadOnlyAdminCannotRerollFromChat(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())
	s.tg.admins[creatorID] = RoleReadOnly

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	s.tap(t, button(t, s.tg.last(t).rows, "Reroll"), 3*time.Second)

	if got := winnerIDs(t, s.store); got[1] != ann().TelegramID {
		t.Fatalf("winners = %v, want Ann still", got)
	}

	if a := s.tg.answers[len(s.tg.answers)-1]; a.text != s.texts.Text("en", i18n.ReviewReadOnly) || !a.alert {
		t.Errorf("answer = %+v, want the read-only alert", a)
	}
}

// Covers AE6.
func TestRerollWithNobodyLeftDropsTheWinner(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann(), bob()})

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Ann"), 0)
	s.tap(t, button(t, s.tg.last(t).rows, "Reroll"), 3*time.Second)

	last := s.tg.last(t)
	if strings.Contains(last.text, "Ann") || !strings.Contains(last.text, "Bob") {
		t.Errorf("message = %s, want Bob alone", last.text)
	}

	for _, row := range last.rows {
		for _, b := range row {
			if strings.Contains(b.Text, "Ann") {
				t.Errorf("button %q left for the removed winner", b.Text)
			}
		}
	}
}

func TestMalformedTapChangesNothing(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann()}, bob())

	s.tap(t, "results:ok:1:1", 0)

	if len(s.tg.shows) != 0 {
		t.Errorf("message changed: %+v", s.tg.shows)
	}
}

// A confirmation drawn before another winner changed rerolls nothing, even though its own
// winner is still current: the admin confirmed against a list that no longer holds.
func TestConfirmAfterAnotherWinnerChangedRerollsNothing(t *testing.T) {
	s := newResultsChatSetup(t, []user.User{ann(), bob()}, cid(), dan())

	_, rows := s.list(t)
	s.tap(t, button(t, rows, "Bob"), 0)
	ok := button(t, s.tg.last(t).rows, "Reroll")

	if reply := s.chat.reviewer.Reroll(t.Context(), s.tg, otherAdmin, reviewID, ann().TelegramID); reply.Stale {
		t.Fatal("the app's reroll was stale")
	}

	s.tap(t, ok, 3*time.Second)

	if got := winnerIDs(t, s.store); got[2] != bob().TelegramID {
		t.Fatalf("winners = %v, want Bob kept", got)
	}

	if a := s.tg.answers[len(s.tg.answers)-1]; a.text != s.texts.Text("en", i18n.ReviewChanged) {
		t.Errorf("answer = %+v, want the changed toast", a)
	}
}
