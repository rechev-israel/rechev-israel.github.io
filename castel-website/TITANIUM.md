# il.cutzz — TITANIUM EDITION (design-only upgrade)

Branch: `titanium-edition` (local). Restore point: git tag `backup/pre-titanium-2026-12-19`
plus a full archive of `castel-website/` taken before any change. Not deployed to production.

## Rule followed
Design layer only. No change to: booking logic, availability, hours, service
durations/prices, double-booking protection, login/permissions, notifications,
automations, the hair-model system, APIs/integrations, the management system,
the database or any customer/appointment data.

## What changed (all files)
| File | Change |
|---|---|
| `assets/titanium.css` (new) | The whole TITANIUM visual layer, loaded last on every page. Delete it → old look returns. |
| `assets/titanium.js` (new) | Decoration only: metal icon per service (picked from the service name already on screen), the hero's 3D chrome object, the mobile glass dock on the home page (its "menu" button just clicks the existing menu button). No requests, no state. |
| `assets/castel.css`, `book.css`, `my.css` | Hard-coded gold colours replaced by tokens (`--gold-rgb`, `--gold2-rgb`, `var(--gold)`). The tokens keep the old gold values, so without titanium.css the result is identical. |
| `assets/castel.js`, `my.js`, `review.js` | Colour literals only (hero canvas, share images, review sheet). Verified: 21 changed lines, identical once colours are masked. |
| 10 × `index.html` | `<link>` to titanium.css + `<script>` for titanium.js; cache-busting hashes; version. |

## Feature inventory — before vs after (automated, mobile + desktop, all 10 pages)
Every page was loaded from the pre-upgrade backup and from the new version and compared:
same links, same buttons, same form fields, same text (home on mobile: +21 characters =
the dock's labels), 0 JavaScript errors, no horizontal scroll.

Pages: home, /book/, /my/, /style/, /duo/, /gift/, /model/, /academy/, /privacy/, /accessibility/.

Booking flow exercised end-to-end against the live API (read-only; sending was blocked
in the test harness): service → day → time → details → confirm → success screen.

Kept features (unchanged behaviour): academy/course sections, programs & prices, curriculum,
registration, barbershop, gallery + lightbox, Instagram, reviews strip + review sheet,
contact + WhatsApp, FAQ, live status, install-as-app prompt, language switch (he/en, RTL),
auto-update, booking (services, staff, calendar, times, premium hours, notes, consent,
remember-me, book-for-someone, duo, model, manage/cancel/arrival/recurring/share), MY area
(next appointment, notifications, quick actions, club card + stamps, VIP card, referral,
history, gallery/uploads, profile), gift, style, privacy, accessibility.

## Design summary
Obsidian background with soft studio light · titanium/chrome palette (no gold) · 3D chrome
wordmark with a slow light sweep · brushed-titanium primary buttons with a specular sweep ·
smoked liquid-glass cards, sheets, header and controls · cinematic hero with a floating
3D chrome object (reacts gently to touch/mouse) · compact vertical service list with a metal
icon per service · minimal chrome progress rail · calendar/times with clear free / taken /
chosen states (chosen = silver) · success: titanium seal with ripple rings · MY area: brushed
titanium club & VIP cards with a moving metallic reflection · floating Liquid Glass tab bar
(MY) and dock (home) with a lit active item · safe-area aware · reduced-motion respected.

## Rollback
- Before deploy: `git checkout claude/castel-studio-ai-os-976xw1` (the branch was never changed).
- After deploy: Netlify "Publish deploy" on the previous production deploy, or remove the two
  `titanium.*` references (the old look comes back exactly).
