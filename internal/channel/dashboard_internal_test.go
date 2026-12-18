package channel

import (
	"testing"
	"time"
)

func TestFill(t *testing.T) {
	day := func(d int) time.Time { return time.Date(2026, time.December, d, 0, 0, 0, 0, time.UTC) }
	starts := []time.Time{day(16), day(17), day(18)}

	got := fill(starts, []Bucket{
		{Start: day(18), Joins: 4, Leaves: 1},
		{Start: day(16).In(time.FixedZone("Kyiv", 2*60*60)), Joins: 2}, // the same instant in another zone
		{Start: day(15), Joins: 9, Leaves: 9},                          // starts no bucket
	})

	want := []Bucket{{Start: day(16), Joins: 2}, {Start: day(17)}, {Start: day(18), Joins: 4, Leaves: 1}}
	if len(got) != len(want) {
		t.Fatalf("got %d buckets, want %d", len(got), len(want))
	}

	for i := range want {
		if !got[i].Start.Equal(want[i].Start) || got[i].Joins != want[i].Joins || got[i].Leaves != want[i].Leaves {
			t.Errorf("bucket %d: got %+v, want %+v", i, got[i], want[i])
		}
	}
}
