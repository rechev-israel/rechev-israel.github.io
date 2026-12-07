# il.cutzz — Customer website upgrade · progress checklist

Persistent record so work can resume without repeating anything. Updated after every phase.
Legend: ✅ live in production · 🟡 built & tested, waiting for website deploy (Netlify) · 🔧 built now (this phase, local) · ⬜ not started · ⛔ needs infrastructure / owner decision.

Architecture (unchanged): customer website = static site `castel-website/` on Netlify (deploy: `castel-studio-os/scripts/site-release.py`);
API + owner system = Next.js `castel-studio-os/` on Vercel (auto-deploys from branch `claude/castel-studio-ai-os-976xw1`); DB = Neon Postgres (Prisma, additive migrations only).
Customer identity on the site = device key issued after booking from that device or opening a booking link (phone-number view = limited, by owner's choice).
Website deploys cost Netlify credits (15/deploy, 300/month on the free plan) → batch website changes into ONE release.

## Phase 0 — Audit (done)
| Area | Status | Notes |
|---|---|---|
| Booking engine (slots, serializable no-double-booking, holds via TimeOff) | ✅ | reused everywhere |
| Booking page `/book/` (5 steps, auto-advance) | ✅ | |
| MY CASTEL portal `/my/` (appointments, history, club, VIP, referral, haircut profile, private gallery, waitlist, rebook) | ✅ base · 🟡 extras | |
| Reviews (auto-publish, banner) · one review per person | ✅ · 🟡 | dedupe on site, no deletion |
| Refer a friend | ✅ | preserved, no new rewards |
| Owner notifications + web push (owner) + auto re-subscribe | ✅ | |
| Style match / guides / product categories `/style/` | 🟡 | |
| Gift cards `/gift/` (manual payment, owner confirms) | 🟡 | off until enabled; real online purchase ⛔ payment provider |
| Countdown, appointment card, Google/ICS calendar, live status (delay/ready), special requests + inspiration photo, post-visit surprise | 🟡 | |
| Hair-model system `/model/` (1/day DB unique, 120 min, 3 photos, owner approval, holds) | ✅ system · 🟡 site | off until enabled |
| Recurring appointment (תור קבוע) | 🔧 system+site (local) | off until enabled |
| PWA (manifest, install popup, auto-update) | ✅ | rename + icon needed |
| WhatsApp messaging | ⛔ | built, not connected (owner postponed) |

## Phase 1 — Branding & essentials
- [x] il.cutzz rebrand of all customer-facing text (site pages, titles, SEO/OG, manifest/PWA name, loader, footer, booking, portal, cards, gift, model, style, ICS/calendar titles, customer-facing server texts). Internal identifiers unchanged.
- [x] Address יריחו 11, אשקלון + copy button + Waze / Google Maps buttons (exact links from the brief) — homepage location card, footer, booking summary + confirmation, MY CASTEL, appointment card, ICS location.
- [ ] Logo image: current files are the old "CS" monogram → header now uses a text wordmark "il.cutzz"; ⛔ owner to supply a logo/icon file for the PWA icon & favicon.

## Phase 2 — Model system
- [x] Rebrand to "il.cutzz MODEL", new description, 7th condition, 9-step flow (conditions and notes as their own steps).
- [ ] MODEL CASTING (owner-published opportunities, same daily limit) — next.

## Phase 3+ — see the owner report for the classified list (Missing / needs infra / needs configuration).

## Status update — 2026-12-07 (local only, not deployed)

### Phase 1 — Branding + address: DONE (local)
- [x] Brand "il.cutzz" across site + server texts (internal ids/keys/paths unchanged: `castel.*` localStorage, API host, file names)
- [x] Wordmark replaces old logo images (header, loader, hero, footer, inner pages); `.ilc/.wm` protected from CSS uppercase
- [x] Playwright innerText scan on /, /book/, /my/, /model/, /style/, /gift/, /academy/: no "CASTEL", "Castel Studio" or "IL.CUTZZ" leaks
- [x] Address יריחו 11, אשקלון + Waze / Google Maps (exact URLs) + copy: homepage contact, booking confirm step, booking success, MY next-appointment card, appointment card sheet, approved model request
- [x] ICS / Google Calendar location = address; ICS description includes Waze link
- [ ] PWA icons still old CS images — needs a logo/icon file from the owner

### Phase 2 — il.cutzz MODEL: PARTIAL (local)
- [x] New description text, 7th condition ("שליחת בקשה אינה מהווה אישור לתור."), name "il.cutzz MODEL"
- [x] 9-step flow: service → conditions → date → time → info → photos → notes → accept → submit
- [ ] MODEL CASTING (shares one-per-day limit) — not started

### Phases 3–8 — not started
