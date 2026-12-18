package channel_test

import (
	"errors"
	"testing"
	"time"

	"github.com/alexander-danilenko/read_wine_bot/internal/channel"
)

func kyiv(t *testing.T) *time.Location {
	t.Helper()

	loc, err := time.LoadLocation("Europe/Kyiv")
	if err != nil {
		t.Fatal(err)
	}

	return loc
}

func TestSpanOf(t *testing.T) {
	loc := kyiv(t)
	at := func(y int, m time.Month, d, h int) time.Time { return time.Date(y, m, d, h, 0, 0, 0, loc) }
	longAgo := at(2020, time.January, 1, 0)

	tests := []struct {
		name   string
		period channel.Period
		now    time.Time
		since  time.Time
		unit   channel.Unit
		count  int
		first  time.Time
		last   time.Time
	}{
		{
			name: "day is 24 hours ending with the current one", period: channel.Day,
			now: time.Date(2026, time.December, 18, 14, 35, 0, 0, loc), since: longAgo,
			unit: channel.HourUnit, count: 24, first: at(2026, time.December, 17, 15), last: at(2026, time.December, 18, 14),
		},
		{
			name: "week is 7 days ending today", period: channel.Week,
			now: at(2026, time.December, 18, 9), since: longAgo,
			unit: channel.DayUnit, count: 7, first: at(2026, time.December, 12, 0), last: at(2026, time.December, 18, 0),
		},
		{
			name: "month is 30 days ending today", period: channel.Month,
			now: at(2026, time.December, 18, 9), since: longAgo,
			unit: channel.DayUnit, count: 30, first: at(2026, time.November, 19, 0), last: at(2026, time.December, 18, 0),
		},
		{
			name: "year is 12 whole months ending this month", period: channel.Year,
			now: at(2026, time.December, 18, 9), since: longAgo,
			unit: channel.MonthUnit, count: 12, first: at(2026, time.January, 1, 0), last: at(2026, time.December, 1, 0),
		},
		{
			name: "all keeps the month logging started in", period: channel.All,
			now: at(2026, time.December, 18, 9), since: at(2026, time.October, 27, 12),
			unit: channel.MonthUnit, count: 3, first: at(2026, time.October, 1, 0), last: at(2026, time.December, 1, 0),
		},
		{
			name: "buckets that end before logging started are left out", period: channel.Week,
			now: at(2026, time.December, 18, 9), since: at(2026, time.December, 16, 10),
			unit: channel.DayUnit, count: 3, first: at(2026, time.December, 16, 0), last: at(2026, time.December, 18, 0),
		},
		{
			name: "week across the end of daylight saving time starts each day at Kyiv midnight", period: channel.Week,
			now: at(2026, time.October, 28, 9), since: longAgo,
			unit: channel.DayUnit, count: 7, first: at(2026, time.October, 22, 0), last: at(2026, time.October, 28, 0),
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			span, err := channel.SpanOf(tt.period, tt.now, tt.since, loc)
			if err != nil {
				t.Fatal(err)
			}

			if span.Unit != tt.unit || len(span.Starts) != tt.count {
				t.Fatalf("got %s × %d, want %s × %d", span.Unit, len(span.Starts), tt.unit, tt.count)
			}

			if !span.From().Equal(tt.first) || !span.Starts[len(span.Starts)-1].Equal(tt.last) {
				t.Errorf("got %v .. %v, want %v .. %v", span.From(), span.Starts[len(span.Starts)-1], tt.first, tt.last)
			}

			for _, s := range span.Starts {
				if tt.unit != channel.HourUnit && (s.In(loc).Hour() != 0 || s.In(loc).Minute() != 0) {
					t.Errorf("bucket %v does not start at Kyiv midnight", s)
				}
			}
		})
	}
}

func TestSpanOfNothingLogged(t *testing.T) {
	span, err := channel.SpanOf(channel.Month, time.Now(), time.Time{}, kyiv(t))
	if err != nil {
		t.Fatal(err)
	}

	if len(span.Starts) != 0 || !span.From().IsZero() {
		t.Errorf("got %d buckets from %v, want none", len(span.Starts), span.From())
	}
}

func TestSpanOfUnknownPeriod(t *testing.T) {
	if _, err := channel.SpanOf("decade", time.Now(), time.Now(), kyiv(t)); !errors.Is(err, channel.ErrUnknownPeriod) {
		t.Errorf("got %v, want ErrUnknownPeriod", err)
	}
}
