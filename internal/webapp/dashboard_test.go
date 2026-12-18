package webapp_test

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"testing"
	"time"

	"github.com/go-telegram/bot/models"

	"github.com/alexander-danilenko/read_wine_bot/internal/channel"
	"github.com/alexander-danilenko/read_wine_bot/internal/giveaway"
	"github.com/alexander-danilenko/read_wine_bot/internal/webapp"
)

const testPrimary = int64(-1001234567890)

// fakeStats returns dash and records what it was asked.
type fakeStats struct {
	dash   channel.Dashboard
	err    error
	called bool
	chatID int64
	period channel.Period
}

func (f *fakeStats) Dashboard(
	_ context.Context, chatID int64, p channel.Period, _ time.Time, _ *time.Location,
) (channel.Dashboard, error) {
	f.called, f.chatID, f.period = true, chatID, p

	return f.dash, f.err
}

type fakeMembers struct {
	n   int
	err error
}

func (f fakeMembers) MemberCount(context.Context, int64) (int, error) { return f.n, f.err }

func newDashboardMux(t *testing.T, role giveaway.Role, stats *fakeStats, members fakeMembers) *http.ServeMux {
	t.Helper()

	log := slog.New(slog.DiscardHandler)
	fake := &fakeGiveaways{role: role}
	ops := webapp.NewOperations(
		nil, fake, fake, webapp.NewPhotos(testToken, nil, log), &fakeUsers{}, testBot,
		webapp.Dashboard{Stats: stats, Members: members, Primary: testPrimary, Loc: time.UTC, Now: time.Now},
		log,
	)

	return newUsersMux(t, ops, &fakeUsers{})
}

func errorCode(t *testing.T, body []byte) string {
	t.Helper()

	var e struct {
		Code string `json:"code"`
	}

	if err := json.Unmarshal(body, &e); err != nil {
		t.Fatal(err)
	}

	return e.Code
}

// A partner never reaches the channel's numbers.
func TestDashboardRefusesPartner(t *testing.T) {
	stats := &fakeStats{}
	mux := newDashboardMux(t, giveaway.RolePartner, stats, fakeMembers{n: 10})

	rec := call(t, mux, "/api/dashboard?period=month", &models.User{ID: 42})
	if rec.Code != http.StatusForbidden || errorCode(t, rec.Body.Bytes()) != giveaway.CodeNotAdmin {
		t.Fatalf("got %d %s, want 403 not_admin", rec.Code, rec.Body)
	}

	if stats.called {
		t.Error("the store was read for a partner")
	}
}

func TestDashboardForReadOnlyAdmin(t *testing.T) {
	start := time.Date(2026, time.December, 18, 0, 0, 0, 0, time.UTC)
	stats := &fakeStats{dash: channel.Dashboard{
		Since:     start.AddDate(0, -2, 0),
		Span:      channel.Span{Unit: channel.DayUnit, Starts: []time.Time{start}},
		Buckets:   []channel.Bucket{{Start: start, Joins: 3, Leaves: 1}},
		AdLinks:   []channel.AdLink{{Name: "Ad", Joins: 10, Base: 10, Kept: 8}},
		Giveaways: []channel.GiveawayGain{{ID: 7, MessageID: 500, Joined: 3, Stayed: 2}},
		Posts:     []channel.PostLeaves{{MessageID: 601, PostedAt: start, Leaves: 2}},
	}}
	mux := newDashboardMux(t, giveaway.RoleReadOnly, stats, fakeMembers{n: 4812})

	rec := call(t, mux, "/api/dashboard?period=week", &models.User{ID: 42})
	if rec.Code != http.StatusOK {
		t.Fatalf("code = %d, body %s", rec.Code, rec.Body)
	}

	if stats.chatID != testPrimary || stats.period != channel.Week {
		t.Errorf("store asked for chat %d, period %s; want the primary channel, week", stats.chatID, stats.period)
	}

	var got struct {
		Since       string `json:"since"`
		Subscribers int    `json:"subscribers"`
		Unit        string `json:"unit"`
		Buckets     []struct {
			Start string `json:"start"`
			Joins int    `json:"joins"`
		} `json:"buckets"`
		Giveaways []struct {
			PostLink string `json:"post_link"`
		} `json:"giveaways"`
		Posts []struct {
			PostLink string `json:"post_link"`
			PostedAt string `json:"posted_at"`
		} `json:"posts"`
	}

	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}

	if got.Subscribers != 4812 || got.Since != "2026-10-18" || got.Unit != "day" {
		t.Errorf("got subscribers %d, since %q, unit %q", got.Subscribers, got.Since, got.Unit)
	}

	if len(got.Buckets) != 1 || got.Buckets[0].Start != "2026-12-18T00:00" || got.Buckets[0].Joins != 3 {
		t.Errorf("buckets = %+v", got.Buckets)
	}

	if len(got.Giveaways) != 1 || got.Giveaways[0].PostLink != "https://t.me/c/1234567890/500" {
		t.Errorf("giveaways = %+v", got.Giveaways)
	}

	if len(got.Posts) != 1 || got.Posts[0].PostedAt != "2026-12-18T00:00" {
		t.Errorf("posts = %+v", got.Posts)
	}
}

func TestDashboardFailures(t *testing.T) {
	failed := errors.New("boom")

	tests := []struct {
		name    string
		path    string
		stats   *fakeStats
		members fakeMembers
		code    int
	}{
		{"unknown period", "/api/dashboard?period=decade", &fakeStats{}, fakeMembers{}, http.StatusUnprocessableEntity},
		{"failed member count", "/api/dashboard?period=day", &fakeStats{}, fakeMembers{err: failed}, http.StatusInternalServerError},
		{"failed store read", "/api/dashboard?period=day", &fakeStats{err: failed}, fakeMembers{}, http.StatusInternalServerError},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			mux := newDashboardMux(t, giveaway.RoleFull, tt.stats, tt.members)

			rec := call(t, mux, tt.path, &models.User{ID: 42})
			if rec.Code != tt.code {
				t.Errorf("code = %d, want %d; body %s", rec.Code, tt.code, rec.Body)
			}
		})
	}
}
