package giveaway_test

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"strings"
	"testing"

	"github.com/alexander-danilenko/read_wine_bot/internal/giveaway"
)

// fixedResults returns the same results, or err, for every giveaway.
type fixedResults struct {
	res giveaway.Results
	err error
}

func (f fixedResults) Results(context.Context, uint) (giveaway.Results, error) {
	return f.res, f.err
}

func twoWinners() fixedResults {
	return fixedResults{res: giveaway.Results{Winners: []giveaway.Winner{
		{TelegramID: 11, FirstName: "Ann", Place: 1},
		{TelegramID: 12, FirstName: "Bob", Place: 2},
	}}}
}

func TestSendReviewToCreator(t *testing.T) {
	h := newHandlerSetup(t)
	g := publish(
		t,
		h.store,
		&giveaway.Giveaway{ChatID: channelID, MessageID: 42, CreatedBy: adminID, Language: "en"},
	)
	h.users.keyboard[adminID] = 77 // an older message with buttons

	giveaway.NewReviewNotifier(
		h.users, twoWinners(), h.texts, h.kb, slog.New(slog.DiscardHandler),
	).SendReview(t.Context(), h.bot, g)

	sent := h.sent()
	if len(sent) != 1 || !strings.Contains(sent[0], "https://t.me/c/1234567890/42") {
		t.Fatalf("sent %q, want one message linking the post", sent)
	}

	for _, link := range []string{`<a href="tg://user?id=11">Ann</a>`, `<a href="tg://user?id=12">Bob</a>`} {
		if !strings.Contains(sent[0], link) {
			t.Errorf("message lacks %s:\n%s", link, sent[0])
		}
	}

	if !slices.Contains(h.deleted(), "77") {
		t.Errorf("deleted %v, want the older message with buttons gone", h.deleted())
	}

	rows := h.keyboard(t)
	if len(rows) != 2 || rows[0][0].Text != "🎲 Ann" || rows[1][0].Text != "🎲 Bob" {
		t.Fatalf("rows = %+v, want a reroll button per winner", rows)
	}

	for _, row := range rows {
		if !strings.HasPrefix(row[0].CallbackData, giveaway.ResultsCallbackPrefix) {
			t.Errorf("reroll button %+v lacks the results prefix", row[0])
		}
	}
}

func TestSendReviewInCreatorsLanguage(t *testing.T) {
	h := newHandlerSetup(t)
	g := publish(
		t,
		h.store,
		&giveaway.Giveaway{ChatID: channelID, MessageID: 42, CreatedBy: adminID, Language: "en"},
	)
	h.users.language[adminID] = "uk"

	giveaway.NewReviewNotifier(
		h.users, twoWinners(), h.texts, h.kb, slog.New(slog.DiscardHandler),
	).SendReview(t.Context(), h.bot, g)

	if sent := h.sent(); len(sent) != 1 || !strings.Contains(sent[0], "розіграшу") {
		t.Errorf("sent %q, want the Ukrainian text", sent)
	}
}

func TestSendReviewWithoutResultsStillTellsCreator(t *testing.T) {
	h := newHandlerSetup(t)
	g := publish(
		t,
		h.store,
		&giveaway.Giveaway{ChatID: channelID, MessageID: 42, CreatedBy: adminID, Language: "en"},
	)

	giveaway.NewReviewNotifier(
		h.users, fixedResults{err: errors.New("db down")}, h.texts, h.kb,
		slog.New(slog.DiscardHandler),
	).SendReview(t.Context(), h.bot, g)

	if sent := h.sent(); len(sent) != 1 || !strings.Contains(sent[0], "https://t.me/c/1234567890/42") {
		t.Fatalf("sent %q, want the message linking the post", sent)
	}

	if rows := h.keyboard(t); len(rows) != 0 {
		t.Errorf("rows = %+v, want no buttons", rows)
	}
}

// The final winners list stays in the chat: its buttons go, and the next message with buttons
// no longer deletes it.
func TestSettleKeepsMessageWithoutButtons(t *testing.T) {
	for _, tt := range []struct {
		name          string
		tracked, want int64
	}{
		{"tracked message is forgotten", 77, 0},
		{"another tracked message is kept", 99, 99},
	} {
		t.Run(tt.name, func(t *testing.T) {
			h := newHandlerSetup(t)
			h.users.keyboard[adminID] = tt.tracked

			h.kb.SettleHTML(t.Context(), h.bot, adminID, 77, "final")

			if got := h.users.keyboard[adminID]; got != tt.want {
				t.Errorf("tracked message = %d, want %d", got, tt.want)
			}

			if len(h.deleted()) != 0 {
				t.Errorf("deleted %v, want nothing deleted", h.deleted())
			}

			if rows := h.keyboard(t); rows == nil || len(rows) != 0 {
				t.Errorf("keyboard = %#v, want an empty keyboard", rows)
			}
		})
	}
}
