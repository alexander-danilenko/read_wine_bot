package webapp

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"

	"github.com/alexander-danilenko/read_wine_bot/internal/channel"
	"github.com/alexander-danilenko/read_wine_bot/internal/giveaway"
)

// Stats reads a channel's dashboard numbers. *channel.Store implements it.
type Stats interface {
	Dashboard(
		ctx context.Context, chatID int64, p channel.Period, now time.Time, loc *time.Location,
	) (channel.Dashboard, error)
}

// MemberCounter reads a channel's subscriber count from Telegram. giveaway.BotAPI implements it.
type MemberCounter interface {
	MemberCount(ctx context.Context, chatID int64) (int, error)
}

// Dashboard is what the dashboard operation reads: the primary channel's numbers, its live
// subscriber count, and the clock and zone its dates are shown in.
type Dashboard struct {
	Stats   Stats
	Members MemberCounter
	Primary int64
	Loc     *time.Location
	Now     func() time.Time
}

type dashboardInput struct {
	Period string `doc:"The rolling window to show" enum:"day,week,month,year,all" query:"period" required:"true"`
}

type bucketBody struct {
	Start  string `doc:"Kyiv start of the bucket, YYYY-MM-DDTHH:MM" json:"start"`
	Joins  int    `doc:"Subscribes in the bucket"                   json:"joins"`
	Leaves int    `doc:"Unsubscribes and removals in the bucket"    json:"leaves"`
}

type adLinkBody struct {
	Name  string `doc:"Invite link name; empty for joins without one"                        json:"name"`
	Joins int    `doc:"Joins through the link in the period"                                 json:"joins"`
	Base  int    `doc:"Joins the retention share counts: all, or those at least 30 days old" json:"base"`
	Kept  int    `doc:"Of base, the subscribers who stayed"                                  json:"kept"`
}

type giveawayGainBody struct {
	ID         uint   `doc:"Giveaway ID"                                      json:"id"`
	AdminLabel string `doc:"Name admins gave the giveaway; empty for none"    json:"admin_label"`
	PostLink   string `doc:"Link to the giveaway post"                        json:"post_link"`
	Joined     int    `doc:"Entrants who subscribed while the giveaway ran"   json:"joined"`
	Stayed     int    `doc:"Of joined, those who have not unsubscribed since" json:"stayed"`
}

type lengthsBody struct {
	UnderDay    int `doc:"Subscriptions that ended in under 1 day"        json:"under_day"`
	UnderWeek   int `doc:"Subscriptions that ended after 1 to 7 days"     json:"under_week"`
	UnderMonth  int `doc:"Subscriptions that ended after 7 to 30 days"    json:"under_month"`
	MonthOrMore int `doc:"Subscriptions that ended after 30 days or more" json:"month_or_more"`
	Joined      int `doc:"Every logged subscribe"                         json:"joined"`
	Still       int `doc:"Logged subscribes still subscribed"             json:"still"`
}

type postLeavesBody struct {
	PostLink string `doc:"Link to the post"                                       json:"post_link"`
	PostedAt string `doc:"Kyiv time of the post, YYYY-MM-DDTHH:MM"                json:"posted_at"`
	Leaves   int    `doc:"Unsubscribes within 24 hours after it, no post between" json:"leaves"`
}

type dashboardBody struct {
	Since       string             `doc:"Kyiv date logging started, YYYY-MM-DD; empty when nothing is logged"       json:"since"`
	Subscribers int                `doc:"Subscriber count now, read live from Telegram"                             json:"subscribers"`
	Unit        string             `doc:"Size of one chart bucket"                                                  json:"unit"`
	Buckets     []bucketBody       `doc:"Joins and leaves per bucket, oldest first; the last is in progress"        json:"buckets"`
	Stayed30    bool               `doc:"Whether ad link kept counts 30-day stays rather than still subscribed"     json:"stayed_30"`
	AdLinks     []adLinkBody       `doc:"Joins per invite link name, most joins first"                              json:"ad_links"`
	Giveaways   []giveawayGainBody `doc:"Giveaways drawn in the period, latest first"                               json:"giveaways"`
	Lengths     lengthsBody        `doc:"How long subscriptions lasted, since logging started, whatever the period" json:"lengths"`
	Posts       []postLeavesBody   `doc:"Posts with the most unsubscribes after them, worst first, at most 5"       json:"posts"`
}

// TransformSchema lists the units as an enum in the spec, so the generated client knows them.
func (dashboardBody) TransformSchema(_ huma.Registry, s *huma.Schema) *huma.Schema {
	if unit, ok := s.Properties["unit"]; ok {
		unit.Enum = []any{channel.HourUnit, channel.DayUnit, channel.MonthUnit}
	}

	return s
}

type dashboardOutput struct {
	Body dashboardBody
}

func (o *Operations) registerDashboard(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "getDashboard",
		Method:      http.MethodGet,
		Path:        "/api/dashboard",
		Summary:     "The primary channel's audience numbers for a period, to its admins",
	}, o.dashboard)
}

func (o *Operations) dashboard(ctx context.Context, in *dashboardInput) (*dashboardOutput, error) {
	c, err := caller(ctx)
	if err != nil {
		return nil, err
	}

	role, err := o.roles.Role(ctx, o.tg, c.User.ID)
	if err != nil {
		return nil, o.apiErr(ctx, fmt.Errorf("read role of user %d: %w", c.User.ID, err))
	}

	if role == giveaway.RolePartner {
		return nil, o.apiErr(ctx, &giveaway.AppError{Code: giveaway.CodeNotAdmin})
	}

	d := o.dash

	subscribers, err := d.Members.MemberCount(ctx, d.Primary)
	if err != nil {
		return nil, o.apiErr(ctx, err)
	}

	stats, err := d.Stats.Dashboard(ctx, d.Primary, channel.Period(in.Period), d.Now(), d.Loc)
	if err != nil {
		return nil, o.apiErr(ctx, err)
	}

	return &dashboardOutput{Body: d.toBody(stats, subscribers)}, nil
}

func (d Dashboard) toBody(s channel.Dashboard, subscribers int) dashboardBody {
	body := dashboardBody{
		Subscribers: subscribers,
		Unit:        string(s.Span.Unit),
		Buckets:     make([]bucketBody, len(s.Buckets)),
		Stayed30:    s.Stayed30,
		AdLinks:     make([]adLinkBody, len(s.AdLinks)),
		Giveaways:   make([]giveawayGainBody, len(s.Giveaways)),
		Lengths:     lengthsBody(s.Lengths),
		Posts:       make([]postLeavesBody, len(s.Posts)),
	}

	if !s.Since.IsZero() {
		body.Since = s.Since.In(d.Loc).Format(time.DateOnly)
	}

	for i, b := range s.Buckets {
		body.Buckets[i] = bucketBody{
			Start: b.Start.In(d.Loc).Format(giveaway.AppTimeLayout), Joins: b.Joins, Leaves: b.Leaves,
		}
	}

	for i, a := range s.AdLinks {
		body.AdLinks[i] = adLinkBody(a)
	}

	for i, g := range s.Giveaways {
		body.Giveaways[i] = giveawayGainBody{
			ID: g.ID, AdminLabel: g.AdminLabel, PostLink: giveaway.PostLink(d.Primary, g.MessageID),
			Joined: g.Joined, Stayed: g.Stayed,
		}
	}

	for i, p := range s.Posts {
		body.Posts[i] = postLeavesBody{
			PostLink: giveaway.PostLink(d.Primary, p.MessageID),
			PostedAt: p.PostedAt.In(d.Loc).Format(giveaway.AppTimeLayout), Leaves: p.Leaves,
		}
	}

	return body
}
