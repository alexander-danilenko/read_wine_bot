# 0015. Winners can be rerolled from the post-draw message in the chat

Status: accepted, 2026-12-18. Issue #59.

## Context

After a draw the creator must find out whether each winner can be contacted, or the prize cannot be handed over. The Bot API cannot tell this reliably: `getChat` answers `chat not found` for users the bot saw only through channel updates. A `tg://user?id=` link in a bot message can tell it: the creator taps it, and the profile opens or does not. The Mini App cannot open such links, only `t.me` ones. So the check happens in the chat, and the reroll belongs next to it. Until now every main action happened in the Mini App (`docs/telegram-ux.md`).

## Decision

The post-draw message names the giveaway post and its channel, then lists the winners as numbered `tg://user` links, with one reroll button per winner and no other button. The text is written to be forwarded: a partner channel that does not use the bot gets it from the creator and checks by hand that each winner subscribes. A reroll button asks for confirmation by changing only the buttons, never the text, and the confirmation ignores taps for 2 seconds after it appears, so a double tap cannot confirm. The confirmed reroll runs through the same `Reviewer.Reroll` as the Mini App's.

The buttons hold no state on the server. Their callback data (`results:<action>:<giveaway>:<winner>:<rerolled>[:<shown at>]`) carries the rerolled-out count the message was drawn for (ADR 0004). A tap whose count no longer matches rerolls nothing and redraws the message from the current results. Once the results are published or closed, a tap turns the message into the final list without buttons, which stays in the chat as history. A reroll in the Mini App sends the creator the message again with the new winners, in place of the old one, so the chat always holds the current list and the review screen needs no button to send the winners. A finished giveaway keeps "Send me the winners", which sends the final list with the same links. Publish and close stay in the Mini App.

## Alternatives rejected

- Skip winners nobody can contact, checked with `getChat` at the draw: the check fails for many real participants (#55, closed).
- The whole review in the chat, publish and close included: two places to keep in step for actions that cannot be undone.
- Keep the message live through `/start`: it breaks the one-message-with-buttons rule; the reroll is still in the app.

## Consequences

- The creator checks each winner and replaces the unreachable ones without opening the Mini App, and the chat and the app share one reroll rule.
- The chat now carries one main action. The `results:` callback namespace is the only one besides `giveaway:join`.
- The message is not updated when an admin publishes or closes in the app; it catches up on the next tap. A reroll in the app replaces it, so the creator gets a new message and a notification for each one.
- All winners must fit one message, so long names are cut: the list is never split.
