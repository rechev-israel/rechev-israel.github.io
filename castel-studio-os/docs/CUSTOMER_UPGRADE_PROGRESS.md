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
- [x] Logo: owner's IC monogram (2026-12-07) → PWA icons (192/512/maskable), apple-touch, favicon, header mark next to the wordmark, appointment card.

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
- [x] PWA icons from the owner's monogram

### Phase 2 — il.cutzz MODEL: PARTIAL (local)
- [x] New description text, 7th condition ("שליחת בקשה אינה מהווה אישור לתור."), name "il.cutzz MODEL"
- [x] 9-step flow: service → conditions → date → time → info → photos → notes → accept → submit
- [x] MODEL CASTING: owner publishes casting calls (hair length / type / current style / concept / requirements / optional dates) in /models; site lists open castings on the model page; applying reuses ModelApplication (castingId) → the DB one-model-per-day index covers castings and general requests together. Closed castings accept nothing. Migration `20261210090000_model_casting`. Tests in tests/models.test.ts.

### Phase 3 — Smart booking & arrival: PARTIAL (local, 2026-12-07)
Migration `20261211090000_arrival` (Appointment.onTheWayAt / arrivedAt, ExperienceSettings.arrival). Service `src/server/services/arrival.ts`, tests `tests/arrival.test.ts`.
- [x] 8.5 Live business status (open / closed / vacation / opening soon) from real hours, special dates and shop-wide closures, Asia/Jerusalem — homepage (`assets/live.js`, `GET /api/public/booking/status`)
- [x] 7.1 Nearest genuinely free appointment on the homepage → booking page with service + day preselected (customer picks the time and confirms)
- [x] 7.2 Last-minute: times freed by cancellations in the last 48 h, starting within 3 days, and still free now. No discounts.
- [x] 7.3 Smart booking: recommendation from the customer's own completed visits (favourite service, usual weekday + time, usual gap); real free slot only; null for new customers / already booked. Shown in MY when there's no upcoming appointment.
- [x] 7.10 Smart reschedule: same appointment row moved atomically (serializable, validated before moving), cancellation notice = change policy, owner notified. MY sheet + link from the booking page.
- [x] 8.2 "אני בדרך" + 8.3 "הגעתי למספרה": one tap each, only near the appointment (3 h / 60 min before), one owner notification each (dedupe), no location tracking; calendar badges "🚶 בדרך" / "✓ הגיע". Owner can switch the buttons off.
- [x] 8.4 Smart arrival: owner-entered entrance / parking / notes (Experience → הגעה), shown next to address + Waze / Maps (homepage, booking page, MY). Empty = not shown.
- [x] 7.4 One-click rebooking (existed: "again" in MY → service preselected), 7.13/7.14 inspiration photo + special requests (existed), 7.15 appointment card + countdown (existed, address added), 7.16 calendar (existed; model requests get no calendar entry until approved)
- [x] 8.1 Live queue = owner's real updates (delay / ready) — existed
- [x] 7.5 Favourites (service / barber / days / hours) in MY → used by the smart recommendation. Only real services and barbers are stored.
- [x] 7.6 + 7.7 Earlier-appointment request: reuses the waitlist (WaitlistEntry.appointmentId). The current appointment stays booked; on a match the customer gets a MY notification and moves it in one tap (smart reschedule). Fulfilled entry → BOOKED.
- [x] 7.8 il.cutzz DUO (/duo/): two services, back-to-back with the same barber, created all-or-nothing in one serializable transaction (Appointment.duoId). Each person gets their own manage link.
- [x] 7.9 Book for someone else: the recipient becomes the customer (no marketing consent, no device token for the booker); booker recorded in bookedByName/Phone + notes.
- [x] 7.11 Transfer: customer request → owner approves/rejects in /transfers (new sidebar item "העברות תורים"). Nothing changes until approval; approval invalidates the old manage link. Migration `20261212090000_booking_plus`.
- [x] 7.12 VIP early access: owner sets "earlyAccessDays" in Experience → VIP; VIP devices see extra booking days. 0 = off.
Tests: tests/booking-plus.test.ts.

### Phase 4 — Personal customer experience: DONE (local, 2026-12-07)
Migration `20261213090000_personal` (additive: HaircutProfile.hair/goals, CustomerPhoto.kind/styleName/appointmentId, Appointment.rating*, Customer.reminderPrefs, new ConsultationRequest). Service `src/server/services/personal.ts`, tests `tests/personal.test.ts` (7).
- [x] 9.1 Personalised homepage: one line for known devices (first name + next appointment, or the next-haircut hint) via portal `glance`; MY home already had greeting / countdown / suggestion / club / notifications
- [x] 9.2 First visit: welcome card in MY (3 steps, services, location, optional hair setup) + dismissible one-line hint on the homepage. Nothing blocks booking.
- [x] 9.3 Hair profile (type / thickness / length / liked styles / products / styling), editable and deletable; 9.4 goals with progress log + done (no growth promises)
- [x] 9.5 Wishlist: photos tagged "רשימת משאלות" with style name, note, favourite, "attach to next appointment" (reuses the special-request flow)
- [x] 9.6 Style match = existing /style/ finder, results can now be saved to "liked styles"; 9.7 Style Battle tab on /style/
- [x] 9.8 Haircut replay: "אותה תספורת שוב" on completed visits → booking with service preselected + an editable note for the barber
- [x] 9.9 Journey timeline + 9.10 transformation strip (real visits, own photos, private ratings, goals — nothing invented)
- [x] 9.11 Before & after slider (draggable, keyboard-accessible range) from the customer's own photos tagged before/after; private
- [x] 9.12 Private haircut rating per completed visit (overall, style, private note, next-time preference) — never published, separate from public reviews
- [x] 9.13 Digital hair passport + 9.14 customer card (name, level VIP / club / customer, visits, stamps, benefits, member no. "ILC-xxxxxxxx" derived one-way from the id — not a credential)
- [x] 9.15 il.cutzz WRAPPED (year / last 6 months / all time) from real completed visits; share image has no name / phone / photos
- [x] 10.1 Care routine from the hair profile (general guidance, product *types* only, no brands / prices / medical claims)
- [x] 10.2 Next-haircut guidance (own average gap, chosen interval, or a labelled 4-week rule of thumb); never books
- [x] 10.3 Optional reminder (off by default) shown in MY only when due and nothing is booked — no SMS / WhatsApp (needs approval)
- [x] 10.4 Personal consultation: question + optional photos (private, shared with the shop only) → owner page /consultations (new sidebar item "ייעוץ אישי"), answer appears in MY + notification. Max 3 open, rate-limited.
- Test infra: vitest now runs DB test files one at a time (integration.test.ts truncates the shared DB; earlier files only passed by timing).

### Phase 5 — Loyalty & retention: DONE (local, 2026-12-07)
Migration `20261214090000_loyalty` (additive: ExperienceSettings.loyalty, PointsEntry, LoyaltyOffer(+Claim), LoyaltyChallenge, RewardShopItem, MembershipPlan, CustomerMembership). Service `src/server/services/loyalty.ts`, tests `tests/loyalty.test.ts` (7). Everything OFF by default; every number and benefit is written by the owner.
- [x] 11.1 Points: ledger (unique refKey per visit / redemption), balance / earned / redeemed / history in MY; "count from date" option; owner manual adjustment on the customer card
- [x] 11.2 Levels SILVER / GOLD / BLACK: owner thresholds (visits) + benefits; 0 = level not used; progress bar to the next level
- [x] 11.3 Personal offers + 11.10 drops (owner page /loyalty): eligibility (all / VIP / level / visits), real dates, real remaining capacity, one claim per customer (DB unique + serializable)
- [x] 11.4 Birthday: voluntary month/day in MY, greeting in the window, benefit only if the owner wrote one (once a year)
- [x] 11.5 Comeback: reward after N days without a visit, shown in MY only (no messages)
- [x] 11.6 Challenges: visits / reviews / qualified referrals in the period, reward only if written
- [x] 11.7 Rewards shop: server-side balance + stock check, atomic (SERIALIZABLE) deduction, client nonce → no double redemption (tested with two parallel requests), history in the ledger
- [x] 11.8 Membership plans: configuration only, no billing; owner activates on the customer card after payment; MY shows remaining haircuts this month
- [x] 11.9 Gift cards: existing system kept (unique GIFT- codes, manual payment confirmation, atomic redemption); no online purchase
- [x] 11.11 Referral kept; new codes "IL-XXXXXX", existing "CS-" codes still valid
- All benefits become LoyaltyReward rows → the existing "rewards earned" list where the owner marks them redeemed.

### Phases 6–8 — not started
