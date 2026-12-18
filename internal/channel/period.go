package channel

import (
	"errors"
	"time"
)

// Period is a rolling window the Mini App dashboard shows, picked with its period switch.
type Period string

// Dashboard periods.
const (
	Day   Period = "day"   // the last 24 hours, by hour
	Week  Period = "week"  // the last 7 days, by day
	Month Period = "month" // the last 30 days, by day
	Year  Period = "year"  // the last 12 months, by month
	All   Period = "all"   // everything since logging started, by month
)

// Unit is the size of one chart bucket. Its value is the field name PostgreSQL's date_trunc takes.
type Unit string

// Bucket units.
const (
	HourUnit  Unit = "hour"
	DayUnit   Unit = "day"
	MonthUnit Unit = "month"
)

// ErrUnknownPeriod is returned for a period that is not one of Periods.
var ErrUnknownPeriod = errors.New("unknown dashboard period")

// Span is the chart buckets of a period and the time they cover: from the start of the oldest
// bucket to now. The last bucket is the one in progress.
type Span struct {
	Unit   Unit
	Starts []time.Time // bucket starts, oldest first
}

// From returns the start of the oldest bucket, or the zero time for an empty span.
func (s Span) From() time.Time {
	if len(s.Starts) == 0 {
		return time.Time{}
	}

	return s.Starts[0]
}

// SpanOf returns p's buckets at now, in loc. Every bucket is whole, so
// none but the current one is partial. Buckets that end before since, the time of the first
// logged event, are left out. A zero since means nothing is logged yet: the span is empty.
func SpanOf(p Period, now, since time.Time, loc *time.Location) (Span, error) {
	now = now.In(loc)

	var (
		span Span
		n    int
		step func(i int) time.Time
	)

	switch p {
	case Day:
		cur := time.Date(now.Year(), now.Month(), now.Day(), now.Hour(), 0, 0, 0, loc)
		// Hours step by real elapsed time, so the hour a DST change repeats or skips stays right.
		span.Unit, n, step = HourUnit, 24, func(i int) time.Time {
			return cur.Add(-time.Duration(i) * time.Hour)
		}
	case Week, Month:
		n = 7
		if p == Month {
			n = 30
		}

		span.Unit, step = DayUnit, func(i int) time.Time {
			return time.Date(now.Year(), now.Month(), now.Day()-i, 0, 0, 0, 0, loc)
		}
	case Year, All:
		n = 12

		if p == All && !since.IsZero() {
			s := since.In(loc)
			n = (now.Year()-s.Year())*12 + int(now.Month()-s.Month()) + 1
		}

		span.Unit, step = MonthUnit, func(i int) time.Time {
			return time.Date(now.Year(), now.Month()-time.Month(i), 1, 0, 0, 0, 0, loc)
		}
	default:
		return Span{}, ErrUnknownPeriod
	}

	if since.IsZero() {
		return span, nil
	}

	for i := n - 1; i >= 0; i-- {
		start := step(i)
		if next := step(i - 1); next.After(since) {
			span.Starts = append(span.Starts, start)
		}
	}

	return span, nil
}
