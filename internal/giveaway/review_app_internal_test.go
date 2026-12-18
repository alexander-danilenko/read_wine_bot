package giveaway

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/alexander-danilenko/read_wine_bot/internal/i18n"
	"github.com/alexander-danilenko/read_wine_bot/internal/user"
)

// noCounts counts no participants; the review tests check winners, not counts.
type noCounts struct{}

func (noCounts) Participants(context.Context, []uint) (map[uint]int, error) {
	return map[uint]int{}, nil
}

// reviewAppStore is the review store as the App's store; the review tests list no running
// giveaways.
type reviewAppStore struct {
	*fakeReviewStore
	RunningLister
}

// reviewTelegram answers the admin checks, records sent results and checks subscriptions.
type reviewTelegram struct {
	*fakeReviewTelegram
	*fakeSubscriptionTelegram
}

// sentReviews records the giveaways whose review the App sent their creator.
type sentReviews []uint

func (s *sentReviews) SendReview(_ context.Context, g Giveaway) { *s = append(*s, g.ID) }

func newReviewApp(t *testing.T, store *fakeReviewStore) *App {
	t.Helper()

	app, _ := newReviewAppSent(t, store)

	return app
}

func newReviewAppSent(t *testing.T, store *fakeReviewStore) (*App, *sentReviews) {
	t.Helper()

	texts, err := i18n.Load()
	if err != nil {
		t.Fatal(err)
	}

	log := slog.New(slog.DiscardHandler)
	svc := &Service{texts: texts, kyiv: time.UTC, now: time.Now, log: log}

	sent := &sentReviews{}

	return NewApp(
		&Editor{svc: svc, giveaways: store, counter: noCounts{}},
		newTestReviewer(t, store),
		reviewAppStore{fakeReviewStore: store},
		sent,
		drawChannel,
	), sent
}

func newReviewTelegram() reviewTelegram {
	return reviewTelegram{
		fakeReviewTelegram: newAdmins(),
		fakeSubscriptionTelegram: &fakeSubscriptionTelegram{
			titles:     map[int64]string{drawChannel: "Read Wine"},
			subscribed: map[int64][]int64{drawChannel: {1}},
			failing:    map[int64]bool{2: true},
		},
	}
}

func wantCode(t *testing.T, err error, code string) {
	t.Helper()

	var appErr *AppError
	if !errors.As(err, &appErr) || appErr.Code != code {
		t.Fatalf("err = %v, want %s", err, code)
	}
}

// AE2: a channel admin who did not create the giveaway reviews and publishes it.
func TestAppReviewByOtherAdmin(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann(), bob()}, cid())
	app, tg := newReviewApp(t, store), newReviewTelegram()

	v, err := app.Review(t.Context(), tg, otherAdmin, reviewID)
	if err != nil {
		t.Fatal(err)
	}

	if len(v.Winners) != 2 || v.Winners[0].FirstName != "Ann" || v.Giveaway.Status != StatusReview {
		t.Fatalf("review = %+v", v)
	}

	// Ann is subscribed; Bob's check fails, which stays unknown, never "not subscribed".
	if got := v.Winners[0].Subscriptions; len(got) != 1 || got[0] != Subscribed {
		t.Errorf("Ann's subscriptions = %v, want subscribed", got)
	}

	if got := v.Winners[1].Subscriptions; len(got) != 1 || got[0] != SubscriptionUnknown {
		t.Errorf("Bob's subscriptions = %v, want unknown", got)
	}
}

// AE2: the other admin publishes once; a second publish and a later review find it closed.
func TestAppPublishOnce(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann(), bob()}, cid())
	app, tg := newReviewApp(t, store), newReviewTelegram()

	if err := app.Publish(t.Context(), tg, otherAdmin, reviewID, 0); err != nil {
		t.Fatal(err)
	}

	sent := len(tg.sent)
	if sent == 0 {
		t.Error("no results posted")
	}

	wantCode(t, app.Publish(t.Context(), tg, otherAdmin, reviewID, 0), CodeStale)

	if len(tg.sent) != sent {
		t.Error("a second publish posted again")
	}

	_, err := app.Review(t.Context(), tg, otherAdmin, reviewID)
	wantCode(t, err, CodeReviewClosed)
}

// A drawn giveaway outside the primary channel is not found, even by its creator.
func TestAppReviewOtherChannel(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	store.giveaways[reviewID].ChatID = otherChannel
	app, tg := newReviewApp(t, store), newReviewTelegram()

	_, err := app.Review(t.Context(), tg, creatorID, reviewID)
	wantCode(t, err, CodeNotFound)
}

// AE3: a user who is no longer a channel admin cannot see or act on the review.
func TestAppReviewNotAdmin(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, tg := newReviewApp(t, store), newReviewTelegram()
	delete(tg.admins, otherAdmin)

	_, err := app.Review(t.Context(), tg, otherAdmin, reviewID)
	wantCode(t, err, CodeNotAdmin)

	_, err = app.Reroll(t.Context(), tg, otherAdmin, reviewID, 1)
	wantCode(t, err, CodeNotAdmin)

	wantCode(t, app.Skip(t.Context(), tg, otherAdmin, reviewID, 0), CodeNotAdmin)
}

func TestAppReroll(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, sent := newReviewAppSent(t, store)
	tg := newReviewTelegram()

	v, err := app.Reroll(t.Context(), tg, creatorID, reviewID, 1)
	if err != nil {
		t.Fatal(err)
	}

	if v.Rerolled != 1 || len(v.Winners) != 1 || v.Winners[0].UserID != 2 {
		t.Fatalf("after reroll = %+v, want Bob in place of Ann", v)
	}

	// Ann was rerolled out already, so a second tap on her reroll is stale.
	_, err = app.Reroll(t.Context(), tg, creatorID, reviewID, 1)
	wantCode(t, err, CodeStale)

	if len(*sent) != 1 || (*sent)[0] != reviewID {
		t.Errorf("reviews sent for %v, want one for the reroll that succeeded", *sent)
	}

	// Publish with the count from before the reroll is stale: the winners changed since.
	wantCode(t, app.Publish(t.Context(), tg, creatorID, reviewID, 0), CodeStale)
}

func TestAppSkipClosesReview(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, tg := newReviewApp(t, store), newReviewTelegram()

	if err := app.Skip(t.Context(), tg, creatorID, reviewID, 0); err != nil {
		t.Fatal(err)
	}

	if len(tg.sent) != 0 {
		t.Error("skip posted results")
	}

	_, err := app.Reroll(t.Context(), tg, creatorID, reviewID, 1)
	wantCode(t, err, CodeStale)
}

func TestAppSendWinnersCannotMessage(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()})
	app, tg := newReviewApp(t, store), newReviewTelegram()

	if err := app.SendWinners(t.Context(), tg, creatorID, reviewID); err != nil {
		t.Fatal(err)
	}

	tg.sendFails = 2
	wantCode(t, app.SendWinners(t.Context(), tg, creatorID, reviewID), CodeCannotMessage)
}

// The review says whether the caller may act on it: only a full admin may. An admin without
// Post messages or Edit messages of others still sees the winners.
func TestAppReviewCanAct(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, tg := newReviewApp(t, store), newReviewTelegram()
	tg.admins[otherAdmin] = RoleReadOnly

	full, err := app.Review(t.Context(), tg, creatorID, reviewID)
	if err != nil || !full.CanAct {
		t.Errorf("full admin's review: can_act %v, err %v; want true", full.CanAct, err)
	}

	v, err := app.Review(t.Context(), tg, otherAdmin, reviewID)
	if err != nil || v.CanAct || len(v.Winners) != 1 {
		t.Errorf("read-only review = %+v, err %v; want the winners with can_act false", v, err)
	}
}

// A read-only admin may send the winners to themselves, but every action that changes the
// results answers read_only and changes nothing.
func TestAppReviewByReadOnlyAdmin(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, tg := newReviewApp(t, store), newReviewTelegram()
	tg.admins[otherAdmin] = RoleReadOnly

	_, err := app.Reroll(t.Context(), tg, otherAdmin, reviewID, ann().TelegramID)
	wantCode(t, err, CodeReadOnly)
	wantCode(t, app.Publish(t.Context(), tg, otherAdmin, reviewID, 0), CodeReadOnly)
	wantCode(t, app.Skip(t.Context(), tg, otherAdmin, reviewID, 0), CodeReadOnly)

	if got := winnerIDs(
		t,
		store,
	); got[1] != ann().TelegramID || !store.pending(t) ||
		len(tg.sent) != 0 {
		t.Fatalf(
			"state changed: winners %v, pending %v, sent %d",
			got,
			store.pending(t),
			len(tg.sent),
		)
	}

	if err := app.SendWinners(
		t.Context(),
		tg,
		otherAdmin,
		reviewID,
	); err != nil ||
		len(tg.sent) != 1 ||
		tg.sent[0].chatID != otherAdmin {
		t.Errorf("send winners: err %v, sent %+v; want one message to the caller", err, tg.sent)
	}
}

// A finished giveaway shows its final winners in place order; one still in review shows none.
func TestAppGetListsFinalWinnersOfFinishedGiveaway(t *testing.T) {
	store := newFakeReviewStore()
	withUsername := ann()
	withUsername.Username = "ann"
	store.drawn([]user.User{withUsername, bob()}, cid())
	app, tg := newReviewApp(t, store), newReviewTelegram()
	tg.photos = map[int64]string{1: "ann-photo"}

	v, err := app.Get(t.Context(), tg, otherAdmin, reviewID)
	if err != nil {
		t.Fatal(err)
	}

	if v.Status != StatusReview || len(v.FinalWinners) != 0 {
		t.Fatalf("in review: status %s, winners %+v; want none listed", v.Status, v.FinalWinners)
	}

	if err = app.Skip(t.Context(), tg, creatorID, reviewID, 0); err != nil {
		t.Fatal(err)
	}

	v, err = app.Get(t.Context(), tg, otherAdmin, reviewID)
	if err != nil {
		t.Fatal(err)
	}

	got := v.FinalWinners
	if v.Status != StatusFinished || len(got) != 2 ||
		got[0].UserID != 1 || got[0].Username != "ann" || got[0].Place != 1 ||
		got[0].PhotoID != "ann-photo" ||
		got[1].UserID != 2 || got[1].Username != "" || got[1].Place != 2 || got[1].PhotoID != "" {
		t.Errorf(
			"finished: status %s, winners %+v; want Ann (@ann, photo) then Bob (no photo)",
			v.Status, got,
		)
	}
}

// The winners of a closed review can still be sent to an admin, who reaches them by link.
func TestAppSendWinnersAfterResultsClosed(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()}, bob())
	app, tg := newReviewApp(t, store), newReviewTelegram()

	if err := app.Skip(t.Context(), tg, creatorID, reviewID, 0); err != nil {
		t.Fatal(err)
	}

	if err := app.SendWinners(t.Context(), tg, otherAdmin, reviewID); err != nil {
		t.Fatalf("send winners after close: %v", err)
	}

	if len(tg.sent) != 1 || !strings.Contains(tg.sent[0].text, `tg://user?id=1`) {
		t.Errorf("sent %+v, want the winners list", tg.sent)
	}

	_, err := app.Reroll(t.Context(), tg, creatorID, reviewID, 1)
	wantCode(t, err, CodeStale)
}

// A giveaway not drawn yet has no winners to send.
func TestAppSendWinnersBeforeDrawIsStale(t *testing.T) {
	store := newFakeReviewStore()
	store.drawn([]user.User{ann()})
	store.giveaways[reviewID].FinishedAt = nil
	store.giveaways[reviewID].ResultsPending = false
	app, tg := newReviewApp(t, store), newReviewTelegram()

	wantCode(t, app.SendWinners(t.Context(), tg, otherAdmin, reviewID), CodeStale)
}
