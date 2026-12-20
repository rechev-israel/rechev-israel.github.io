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

- **Phase 1c — analytics:** analytics page marked live; busy-hours heatmap (90 days, weekday × hour); link to the
  intelligence center.
- **Phase 2 — business intelligence (`/intelligence`, finance.view):** migration `20261217090000_intelligence`
  (`BusinessGoal`, `MarketEntry`, `SiteEvent` — additive). Radar (last 7 days vs 4-week average, needs a baseline),
  money leaks (no-shows, late cancels by the real cancel-notice rule, completed-but-unpaid), root cause
  (day / hour / lead time / source / reasons), opportunities (customers past their own visit rhythm, quiet days, waitlist),
  monthly goals with actuals, decision lab (owner assumptions over the real 90-day baseline, break-even loss),
  business score (only parts that have enough data), revenue by service. Pure logic in `src/domain/intelligence.ts`.
- **Phase 3 — AI:** "boardroom" uses the existing CEO agent with real hub facts and saved history. Without
  `ANTHROPIC_API_KEY` it shows "not configured" — nothing simulated.
- **Phase 4 — market intelligence:** manual log only (competitor price/offer/trend/note); a source and a non-future date
  are required. No scraping, no invented competitor data.
- **Phase 5 — website:** `assets/track.js` sends anonymous, cookie-less counts (page views, booking funnel steps, MY
  opens, call/WhatsApp clicks, story/poll/assistant use) to `/api/public/events` (allow-listed names, sanitized paths,
  rate-limited, daily aggregates — no IP or identity stored; Do-Not-Track respected). Funnel + pages shown in the
  "website" tab. Privacy page updated.
- **Phase 6:** time machine (compare any two months), focus list (what needs you now), system health (DB, live site
  version, booking open, push subscriptions, last notification / online booking), owner-only JSON backup
  `/api/admin/export` (audit-logged; no password, token or gift-code hashes).
- **Phase 7 — tests:** `tests/intelligence.test.ts` (12) — full suite 205 passing; local E2E of every tab.

- **Cookies (owner request):** consent banner on every site page ("accept" / "essential only", changeable from the
  privacy page). Only after "accept": first-party cookie `castel_vid` (random id) sent to our own API, stored as a
  one-way hash. Migration `20261220090000_site_visitors` (`SiteVisitor`, `SiteVisit` — additive). Website tab shows
  unique / returning visitors and where each one stopped on the way to booking. No ads, no third parties.

## Not implemented (deliberately)
- Remote config / A-B tests / experiments engine, customer "view mode", voice, digital twin, AI self-review/missions:
  would change live behaviour or need paid services — need a separate go-ahead.
- Emergency mode = existing "booking closed" setting; playbook = existing knowledge base. Not duplicated.

## Costs
No new paid services. AI features cost only if an Anthropic key is added (pay per use).
