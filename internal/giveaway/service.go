package giveaway

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/alexander-danilenko/read_wine_bot/internal/i18n"
)

// StartResult is the outcome of the post check or of creating a giveaway on a channel post.
type StartResult int

// Start outcomes, each answered with its own reply to the admin.
const (
	Created  StartResult = iota // button attached and giveaway saved
	Exists                      // the admin's own giveaway, published or cancelled, is on the post
	Taken                       // another admin's giveaway, published or cancelled, is on the post
	NotAdmin                    // the admin is not an admin of the primary channel
	ReadOnly                    // the admin lacks Post messages or Edit messages of others there
	NoRights                    // the bot cannot read the channel's admins or edit the post
	Failed                      // anything else went wrong
)

// JoinResult is the outcome of a tap on the join button.
type JoinResult int

// Join outcomes, each answered with its own popup.
const (
	Joined        JoinResult = iota // the user is now a participant
	AlreadyJoined                   // the user was a participant before this tap
	JoinFailed                      // the tap could not be recorded
	Ended                           // the giveaway is past its end time; nothing was recorded
)

// Storage finds the giveaway on a post, publishes drafts and records participants. *Store
// implements it.
type Storage interface {
	Post(ctx context.Context, chatID, messageID int64) (Giveaway, error)
	Publish(ctx context.Context, id uint) error
	Join(ctx context.Context, giveawayID uint, telegramID int64) (bool, error)
}

// Drafts saves the unpublished giveaways that App.Create saves before it attaches the button. *Store implements it.
type Drafts interface {
	SaveDraft(ctx context.Context, g *Giveaway) error
	Draft(ctx context.Context, userID int64) (Giveaway, error)
	DeleteDraft(ctx context.Context, userID int64) error
}

// ErrPostGone means the channel post no longer exists, so the bot cannot put a button on it.
var ErrPostGone = errors.New("channel post not found")

// Telegram is what the rules need from the Telegram API.
type Telegram interface {
	MemberReader
	// CanRunGiveaways reports whether the bot may edit the channel's posts, to attach the join
	// button, and post in it, to publish the results.
	CanRunGiveaways(ctx context.Context, chatID int64) (bool, error)
	// AttachButton puts a join button with label and a link to the @read_wine channel under
	// the channel post. A post that already carries those buttons counts as success; a deleted
	// post returns ErrPostGone.
	AttachButton(ctx context.Context, chatID, messageID int64, label string) error
}

// Service holds the giveaway rules: who may start one and what a tap records.
type Service struct {
	store  Storage
	drafts Drafts
	texts  *i18n.Catalog
	kyiv   *time.Location   // end dates and times are typed and shown in Kyiv time
	now    func() time.Time // the clock; tests fix it
	log    *slog.Logger
}

// NewService returns a Service.
func NewService(
	store Storage, drafts Drafts,
	texts *i18n.Catalog, kyiv *time.Location, now func() time.Time, log *slog.Logger,
) *Service {
	return &Service{store: store, drafts: drafts, texts: texts, kyiv: kyiv, now: now, log: log}
}

// Join records the user as a participant of the giveaway on the channel post. It also
// returns the giveaway's language for the popup, or "" if no giveaway runs on the post.
func (s *Service) Join(ctx context.Context, chatID, messageID, userID int64) (JoinResult, string) {
	log := s.log.With("chat_id", chatID, "message_id", messageID, "user_id", userID)

	g, err := s.store.Post(ctx, chatID, messageID)
	if err != nil {
		log.ErrorContext(ctx, "find giveaway for join", "error", err)

		return JoinFailed, ""
	}

	// A cancelled giveaway's post has no button; a tap on one left behind joins nothing.
	if !g.Published {
		return JoinFailed, ""
	}

	// The button stays on the post until the next minute's draw removes it.
	if g.State(s.now()) != Active {
		return Ended, g.Language
	}

	added, err := s.store.Join(ctx, g.ID, userID)
	if err != nil {
		log.ErrorContext(ctx, "join giveaway", "error", err)

		return JoinFailed, g.Language
	}

	if !added {
		return AlreadyJoined, g.Language
	}

	return Joined, g.Language
}

// checkPost checks, in order, that the admin is a full admin of the channel, the primary one,
// that the post carries no published or cancelled giveaway and that the bot may edit its
// posts. It returns the failed outcome and false, or true when every check passes.
func (s *Service) checkPost(
	ctx context.Context,
	tg Telegram,
	adminID, chatID, messageID int64,
) (StartResult, bool) {
	log := s.log.With("chat_id", chatID, "message_id", messageID, "user_id", adminID)

	if result, ok := s.checkRole(ctx, tg, adminID, chatID); !ok {
		return result, false
	}

	g, err := s.store.Post(ctx, chatID, messageID)
	if err == nil {
		if g.CreatedBy == adminID {
			return Exists, false
		}

		return Taken, false
	}

	if !errors.Is(err, ErrNotFound) {
		log.ErrorContext(ctx, "find giveaway", "error", err)

		return Failed, false
	}

	return s.checkBot(ctx, tg, adminID, chatID)
}

// checkRole checks that the admin is a full admin of the channel, the primary one. It
// returns the failed outcome and false, or Created and true. A failed lookup is Failed, never
// NotAdmin.
func (s *Service) checkRole(
	ctx context.Context,
	tg MemberReader,
	adminID, chatID int64,
) (StartResult, bool) {
	role, err := roleIn(ctx, tg, s.log, chatID, adminID)
	if err != nil {
		s.log.ErrorContext(
			ctx,
			"read admin role",
			"chat_id",
			chatID,
			"user_id",
			adminID,
			"error",
			err,
		)

		return Failed, false
	}

	switch role {
	case RoleFull:
		return Created, true
	case RoleReadOnly:
		return ReadOnly, false
	case RolePartner:
		return NotAdmin, false
	default:
		return NotAdmin, false
	}
}

// checkBot checks that the bot may run giveaways in the channel. It returns NoRights and
// false, or Created and true.
func (s *Service) checkBot(
	ctx context.Context,
	tg Telegram,
	adminID, chatID int64,
) (StartResult, bool) {
	canRun, err := tg.CanRunGiveaways(ctx, chatID)
	if err != nil || !canRun {
		s.log.WarnContext(ctx, "check bot rights", "chat_id", chatID, "user_id", adminID,
			"can_run_giveaways", canRun, "error", err)

		return NoRights, false
	}

	return Created, true
}
