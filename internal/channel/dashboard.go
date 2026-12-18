package channel

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// Dashboard is every number the Mini App dashboard shows for one channel and period. The rules
// follow docs/channel-analytics.md.
type Dashboard struct {
	Since     time.Time // the first logged event; zero when nothing is logged yet
	Span      Span
	Buckets   []Bucket // joins and leaves per bucket of Span, oldest first
	AdLinks   []AdLink
	Stayed30  bool // whether AdLink.Kept counts joins that stayed 30 days (Year, All) or are still subscribed now
	Giveaways []GiveawayGain
	Lengths   Lengths
	Posts     []PostLeaves
}

// Bucket is the joins and leaves (unsubscribes plus removals) in one chart bucket.
type Bucket struct {
	Start  time.Time
	Joins  int
	Leaves int
}

// AdLink is the joins through one invite link name in the span. Kept of Base subscribers stayed:
// still subscribed now, or, when Dashboard.Stayed30, for 30 days out of the joins at least 30 days
// old. An empty name groups joins without a link name.
type AdLink struct {
	Name  string
	Joins int
	Base  int
	Kept  int
}

// GiveawayGain is a giveaway drawn in the span: its entrants who joined the channel during its
// run, from setup to draw, and how many of them have not left since.
type GiveawayGain struct {
	ID         uint
	MessageID  int64
	AdminLabel string
	FinishedAt time.Time
	Joined     int
	Stayed     int
}

// Lengths groups every logged subscription by how long it lasted, since logging started.
type Lengths struct {
	UnderDay    int // ended in under 1 day
	UnderWeek   int // 1 to under 7 days
	UnderMonth  int // 7 to under 30 days
	MonthOrMore int // 30 days or more
	Joined      int // every logged join
	Still       int // logged joins still subscribed
}

// PostLeaves is a post in the span and the unsubscribes it is blamed for: those within 24 hours
// after it with no later post in between.
type PostLeaves struct {
	MessageID int64
	PostedAt  time.Time
	Leaves    int
}

// maxPosts is how many posts the dashboard lists, worst first.
const maxPosts = 5

// windowed numbers every event of a channel with the kind and time of the user's next event, so a
// join knows whether and when it ended. A join and a leave in the same second sort join first.
const windowed = `SELECT kind, invite_link_name, happened_at,
	LEAD(kind) OVER w AS next_kind,
	LEAD(happened_at) OVER w AS next_at
FROM channel_member_events
WHERE chat_id = @chat
WINDOW w AS (PARTITION BY user_id ORDER BY happened_at, kind = 'joined' DESC, id)`

// Dashboard returns chatID's dashboard for p at now, with buckets in loc.
func (s *Store) Dashboard(
	ctx context.Context, chatID int64, p Period, now time.Time, loc *time.Location,
) (Dashboard, error) {
	var since sql.NullTime
	if err := s.db.WithContext(ctx).
		Raw(`SELECT MIN(happened_at) FROM channel_member_events WHERE chat_id = ?`, chatID).
		Scan(&since).Error; err != nil {
		return Dashboard{}, fmt.Errorf("read logging start of chat %d: %w", chatID, err)
	}

	span, err := SpanOf(p, now, since.Time, loc)
	if err != nil {
		return Dashboard{}, err
	}

	d := Dashboard{Since: since.Time, Span: span, Stayed30: p == Year || p == All}
	if len(span.Starts) == 0 {
		return d, nil
	}

	// Hours are truncated in UTC: Kyiv's offsets are whole hours, and Kyiv time would fold the hour
	// a DST change repeats into one bucket, while Span keeps both.
	tz := loc.String()
	if span.Unit == HourUnit {
		tz = "UTC"
	}

	args := map[string]any{
		"chat": chatID, "from": span.From(), "now": now, "unit": string(span.Unit), "tz": tz, "limit": maxPosts,
	}

	for _, read := range []func(context.Context, map[string]any, *Dashboard) error{
		s.buckets, s.adLinks, s.giveaways, s.lengths, s.posts,
	} {
		if err := read(ctx, args, &d); err != nil {
			return Dashboard{}, fmt.Errorf("read dashboard of chat %d: %w", chatID, err)
		}
	}

	return d, nil
}

func (s *Store) buckets(ctx context.Context, args map[string]any, d *Dashboard) error {
	var rows []Bucket

	// The three-argument date_trunc returns the bucket start as an instant, so it equals Span's.
	err := s.db.WithContext(ctx).Raw(`SELECT date_trunc(@unit, happened_at, @tz) AS start,
		COUNT(*) FILTER (WHERE kind = 'joined') AS joins,
		COUNT(*) FILTER (WHERE kind <> 'joined') AS leaves
	FROM channel_member_events
	WHERE chat_id = @chat AND happened_at >= @from AND happened_at <= @now
	GROUP BY 1`, args).Scan(&rows).Error
	if err != nil {
		return fmt.Errorf("count joins and leaves: %w", err)
	}

	d.Buckets = fill(d.Span.Starts, rows)

	return nil
}

// fill returns a bucket for each of starts, with the counts of the row that starts with it, or
// zeros. A row that starts no bucket is dropped.
func fill(starts []time.Time, rows []Bucket) []Bucket {
	out := make([]Bucket, len(starts))
	for i, start := range starts {
		out[i].Start = start

		for _, r := range rows {
			if r.Start.Equal(start) {
				out[i].Joins, out[i].Leaves = r.Joins, r.Leaves
			}
		}
	}

	return out
}

func (s *Store) adLinks(ctx context.Context, args map[string]any, d *Dashboard) error {
	var rows []struct {
		Name                     string
		Joins, Still             int
		Eligible30, Stayed30Days int
	}

	err := s.db.WithContext(ctx).Raw(`WITH events AS (`+windowed+`)
	SELECT invite_link_name AS name,
		COUNT(*) AS joins,
		COUNT(*) FILTER (WHERE next_kind IS NULL OR next_kind = 'joined') AS still,
		COUNT(*) FILTER (WHERE happened_at <= CAST(@now AS timestamptz) - interval '30 days') AS eligible30,
		COUNT(*) FILTER (WHERE happened_at <= CAST(@now AS timestamptz) - interval '30 days' AND (
			next_kind IS NULL OR next_kind = 'joined' OR next_at > happened_at + interval '30 days'
		)) AS stayed30_days
	FROM events
	WHERE kind = 'joined' AND happened_at >= @from AND happened_at <= @now
	GROUP BY invite_link_name
	ORDER BY joins DESC, name`, args).Scan(&rows).Error
	if err != nil {
		return fmt.Errorf("count ad link joins: %w", err)
	}

	d.AdLinks = make([]AdLink, len(rows))
	for i, r := range rows {
		d.AdLinks[i] = AdLink{Name: r.Name, Joins: r.Joins, Base: r.Joins, Kept: r.Still}
		if d.Stayed30 {
			d.AdLinks[i].Base, d.AdLinks[i].Kept = r.Eligible30, r.Stayed30Days
		}
	}

	return nil
}

func (s *Store) giveaways(ctx context.Context, args map[string]any, d *Dashboard) error {
	// The table names are written out, as in KnownChannels: importing package giveaway would
	// make an import cycle. A cancelled giveaway never has finished_at.
	err := s.db.WithContext(ctx).Raw(`SELECT g.id, g.message_id,
		COALESCE(g.admin_label, '') AS admin_label, g.finished_at,
		COUNT(j.joined_at) AS joined,
		COUNT(j.joined_at) FILTER (WHERE NOT EXISTS (
			SELECT 1 FROM channel_member_events l
			WHERE l.chat_id = g.chat_id AND l.user_id = p.user_id
				AND l.kind <> 'joined' AND l.happened_at > j.joined_at
		)) AS stayed
	FROM giveaways g
	LEFT JOIN giveaway_participants p ON p.giveaway_id = g.id
	LEFT JOIN LATERAL (
		SELECT MAX(e.happened_at) AS joined_at
		FROM channel_member_events e
		WHERE e.chat_id = g.chat_id AND e.user_id = p.user_id AND e.kind = 'joined'
			AND e.happened_at BETWEEN g.created_at AND g.finished_at
	) j ON true
	WHERE g.chat_id = @chat AND g.finished_at >= @from AND g.finished_at <= @now
	GROUP BY g.id
	ORDER BY g.finished_at DESC`, args).Scan(&d.Giveaways).Error
	if err != nil {
		return fmt.Errorf("count giveaway joins: %w", err)
	}

	return nil
}

func (s *Store) lengths(ctx context.Context, args map[string]any, d *Dashboard) error {
	err := s.db.WithContext(ctx).Raw(`WITH events AS (`+windowed+`),
	lasted AS (
		SELECT CASE WHEN next_kind IS NULL OR next_kind = 'joined' THEN NULL
			ELSE next_at - happened_at END AS lasted
		FROM events WHERE kind = 'joined'
	)
	SELECT COUNT(*) FILTER (WHERE lasted < interval '1 day') AS under_day,
		COUNT(*) FILTER (WHERE lasted >= interval '1 day' AND lasted < interval '7 days') AS under_week,
		COUNT(*) FILTER (WHERE lasted >= interval '7 days' AND lasted < interval '30 days') AS under_month,
		COUNT(*) FILTER (WHERE lasted >= interval '30 days') AS month_or_more,
		COUNT(*) AS joined,
		COUNT(*) FILTER (WHERE lasted IS NULL) AS still
	FROM lasted`, args).Scan(&d.Lengths).Error
	if err != nil {
		return fmt.Errorf("group subscription lengths: %w", err)
	}

	return nil
}

func (s *Store) posts(ctx context.Context, args map[string]any, d *Dashboard) error {
	err := s.db.WithContext(ctx).Raw(`WITH posts AS (
		-- An album arrives as one post per photo, all with the same time: keep the first.
		SELECT DISTINCT ON (posted_at) message_id, posted_at
		FROM channel_posts
		WHERE chat_id = @chat AND posted_at >= @from
		ORDER BY posted_at, message_id
	),
	leaves AS (
		SELECT (SELECT p.message_id FROM posts p
			WHERE p.posted_at <= e.happened_at AND p.posted_at > e.happened_at - interval '24 hours'
			ORDER BY p.posted_at DESC LIMIT 1) AS message_id
		FROM channel_member_events e
		WHERE e.chat_id = @chat AND e.kind = 'left' AND e.happened_at >= @from
	)
	SELECT p.message_id, p.posted_at, COUNT(*) AS leaves
	FROM posts p JOIN leaves l ON l.message_id = p.message_id
	WHERE p.posted_at >= @from AND p.posted_at <= @now
	GROUP BY p.message_id, p.posted_at
	ORDER BY leaves DESC, p.posted_at DESC
	LIMIT @limit`, args).Scan(&d.Posts).Error
	if err != nil {
		return fmt.Errorf("blame unsubscribes on posts: %w", err)
	}

	return nil
}
