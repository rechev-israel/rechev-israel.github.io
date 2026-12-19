# il.cutzz — OS upgrade: audit & progress

Rules kept throughout: additive migrations only, no production data deleted or overwritten, prices/durations untouched,
internal ids and `castel.*` keys unchanged, no fake data, no new paid integrations or WhatsApp automation, nothing public
from a customer without their consent + owner approval.

## Done
- **Phase 1a — rebrand:** visible "CASTEL STUDIO" → "il.cutzz" (lowercase) in the management app, manifest, Apple web-app
  title, app icons and BrandMark use the website logo (`public/brand/*`, public route). Database business names and internal
  identifiers are unchanged.
- **Phase 1b — notification center:** migration `20261216090000_notification_center` (`Notification.archivedAt`,
  `User.notifMuted`). Categories/priority derived from existing `kind`/`level`; needs-action section, day groups, search,
  category chips, bulk read/unread/archive, archive view with restore (nothing deleted), muted categories excluded from
  the bell and dashboard. Tests: `tests/notification-center.test.ts`.
- **Customer phases 6–8 backend:** migration `20261215090000_community_support` — `CommunityPost`, `CommunityReport`,
  `StylePoll`, `StyleVote`, `SupportRequest`, `Customer.notifSeenAt`, `CustomerPhoto.publicConsent(+At)`.
  Services `community.ts` / `support.ts`, public routes `/api/public/community(/media)`, portal actions
  `photo.consent`, `support.create|close`, `notif.seen`, `poll.vote`. Owner pages `/community`, `/support`.
  Tests: `tests/community.test.ts`.

## Not done yet (needs a new go-ahead)
Phase 1c analytics completion, integration status page, Phases 2–7 of the upgrade spec.
