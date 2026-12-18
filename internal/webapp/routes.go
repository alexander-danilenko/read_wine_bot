package webapp

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"

	"github.com/alexander-danilenko/read_wine_bot/internal/giveaway"
)

// Operations implements the API over the domain services it calls. The zero value only
// registers the operations, which is enough to render the spec.
type Operations struct {
	tg            Telegram
	reader        GiveawayReader
	writer        GiveawayWriter
	actions       GiveawayActions
	reviewReader  ReviewReader
	reviewActions ReviewActions
	winners       WinnersSender
	channels      ChannelLister
	roles         RoleReader
	langs         LanguageSaver
	photos        *Photos
	dash          Dashboard
	bot           string // the bot's username, without the @, for the partner link
	log           *slog.Logger
}

// Telegram is every Telegram call the operations make. giveaway.BotAPI implements it.
type Telegram interface {
	giveaway.AppTelegram
	giveaway.ReviewTelegramAll
	giveaway.ChannelsTelegram
}

// Giveaways is the giveaway rules the giveaway and me operations call. *giveaway.App implements it.
type Giveaways interface {
	GiveawayReader
	GiveawayWriter
	GiveawayActions
	ChannelLister
	RoleReader
}

// Reviews is the review rules the review operations call. *giveaway.App implements it.
type Reviews interface {
	ReviewReader
	ReviewActions
	WinnersSender
}

// RoleReader reads what a user may do in the app. *giveaway.App implements it.
type RoleReader interface {
	Role(ctx context.Context, tg giveaway.MemberReader, userID int64) (giveaway.Role, error)
}

// ChannelLister lists the channels where the bot is an admin by the caller's role.
// *giveaway.App implements it.
type ChannelLister interface {
	MyChannels(
		ctx context.Context, tg giveaway.ChannelsTelegram, userID int64, asPartner bool,
	) (giveaway.ChannelLists, error)
}

// NewOperations returns the API's operations over g and r. tg makes the Telegram calls, langs saves
// the language a user picks, bot is the bot's username for the link that adds it to a partner channel,
// and dash is what the dashboard reads.
func NewOperations(
	tg Telegram, g Giveaways, r Reviews, photos *Photos, langs LanguageSaver, bot string, dash Dashboard,
	log *slog.Logger,
) *Operations {
	return &Operations{
		tg:            tg,
		reader:        g,
		writer:        g,
		actions:       g,
		reviewReader:  r,
		reviewActions: r,
		winners:       r,
		channels:      g,
		roles:         g,
		langs:         langs,
		photos:        photos,
		dash:          dash,
		bot:           bot,
		log:           log,
	}
}

// Register adds every operation to api.
func (o *Operations) Register(api huma.API) {
	o.registerMe(api)
	o.registerGiveaways(api)
	o.registerReviews(api)
	o.registerDashboard(api)
}

// NewMux routes the Mini App: the API behind Auth, and the static files.
func NewMux(
	static http.Handler,
	auth *Auth,
	ops *Operations,
	photos *Photos,
	version string,
) *http.ServeMux {
	apiMux := http.NewServeMux()
	ops.Register(NewAPI(apiMux, version))

	mux := http.NewServeMux()
	mux.Handle("/", static)
	mux.Handle(photoPath, photos)
	mux.Handle("/api/", auth.Wrap(finishWrites(apiMux)))

	return mux
}

// finishWrites lets a request that changes data run to the end even if the client goes away:
// a giveaway write is several Telegram and database steps that must not stop halfway.
func finishWrites(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet || r.Method == http.MethodHead {
			next.ServeHTTP(w, r)

			return
		}

		ctx, cancel := context.WithTimeout(context.WithoutCancel(r.Context()), writeTimeout)
		defer cancel()

		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
