/* il.cutzz DUO · two appointments back to back with the same barber (you + a friend).
   Times come from the live engine; both appointments are created together or not at all. */
(function () {
  "use strict";
  var root = document.querySelector("[data-castel-duo]"); if (!root) return;
  var API = "https://castel-studio-delta.vercel.app/api/public/booking";
  var DEV = "castel.booking.device", MEM = "castel.booking.me";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var lang = function () { return document.documentElement.lang === "en" ? "en" : "he"; };
  var read = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var store = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  var me = (function () { try { return JSON.parse(read(MEM) || "null") || {}; } catch (e) { return {}; } })();

  var T = {
    he: {
      title: "תור זוגי", intro: "שני תורים רצופים אצל אותו ספר, לך ולחבר.", back: "חזרה", stepOf: "שלב {n} מתוך 5", steps: ["שירותים", "יום", "שעה", "פרטים", "אישור"],
      h1: "מה כל אחד עושה?", you: "אני", friend: "החבר/ה", h2: "בחירת יום", h2s: "ימים שבהם יש מקום לשניכם ברצף", h3: "בחירת שעה", h3s: "השעה שבה מתחיל התור הראשון", h4: "הפרטים של שניכם", h5: "אישור", next: "המשך",
      name: "שם מלא", phone: "טלפון נייד", terms: "אני מאשר/ת שמירת הפרטים לצורך ניהול התורים וקבלת אישור ותזכורות (<a href=\"/privacy/\">מדיניות פרטיות</a>). הפרטים של החבר/ה נמסרו בהסכמתו/ה.", mkt: "אשמח לקבל עדכונים ומבצעים (לא חובה).",
      noDays: "אין כרגע יום עם מקום לשני תורים רצופים. נסו שירותים אחרים או קבעו בנפרד.", noTimes: "אין שעה פנויה לשניכם ביום הזה.", then: "ואז", total: "סה״כ", min: "דק׳",
      confirm: "אישור שני התורים", sending: "קובע…", okT: "שני התורים נקבעו!", okS: "קבעתם תור זוגי. שמרו את הקישורים, ושלחו לחבר/ה את הקישור לתור שלו/ה.", mine: "התור שלי", his: "הקישור לתור של החבר/ה", copy: "העתקה", copied: "הועתק ✓", myArea: "לאזור האישי", home: "לדף הבית",
      e: { name: "נא למלא שם מלא לשניכם.", phone: "מספר טלפון לא תקין.", terms: "יש לאשר את שמירת הפרטים.", same_phone: "צריך שני מספרי טלפון שונים.", slot_taken: "השעה נתפסה הרגע. בחרו שעה אחרת.", limit: "לאחד מכם כבר יש תורים פתוחים. לשינוי צרו קשר עם המספרה.", blocked: "לא ניתן לקבוע אונליין. צרו קשר עם המספרה.", rate_limited: "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.", err: "משהו השתבש. נסו שוב." }
    },
    en: {
      title: "Duo booking", intro: "Two appointments back to back with the same barber, for you and a friend.", back: "Back", stepOf: "Step {n} of 5", steps: ["Services", "Day", "Time", "Details", "Confirm"],
      h1: "What is each of you having?", you: "Me", friend: "My friend", h2: "Choose a day", h2s: "Days with room for both of you in a row", h3: "Choose a time", h3s: "When the first appointment starts", h4: "Both your details", h5: "Confirm", next: "Continue",
      name: "Full name", phone: "Mobile phone", terms: "I agree to the details being stored to manage the appointments and send confirmations and reminders (<a href=\"/privacy/\">privacy policy</a>). My friend agreed to share their details.", mkt: "Send me news and offers (optional).",
      noDays: "No day has room for two appointments in a row right now. Try other services or book separately.", noTimes: "No free time for both of you on this day.", then: "then", total: "Total", min: "min",
      confirm: "Confirm both appointments", sending: "Booking…", okT: "Both appointments are booked!", okS: "Your duo booking is set. Keep the links and send your friend the link to their appointment.", mine: "My appointment", his: "Link to your friend's appointment", copy: "Copy", copied: "Copied ✓", myArea: "My account", home: "Home",
      e: { name: "Please enter both full names.", phone: "Invalid phone number.", terms: "Please accept the terms.", same_phone: "Two different phone numbers are needed.", slot_taken: "That time was just taken. Pick another.", limit: "One of you already has open appointments. Please contact the shop.", blocked: "Online booking isn't available. Please contact the shop.", rate_limited: "Too many attempts. Try again in a few minutes.", err: "Something went wrong. Please try again." }
    }
  };
  var L = function () { return T[lang()]; };
  var fmt = function (d, o) { return new Intl.DateTimeFormat(lang() === "he" ? "he-IL" : "en-GB", Object.assign({ timeZone: "UTC" }, o)).format(new Date(d + "T12:00:00Z")); };
  var S = { step: 1, dir: "fwd", cfg: null, a: "", b: "", days: null, date: "", slots: null, start: null, label: "", second: "", form: { an: me.name || "", ap: me.phone || "", bn: "", bp: "", terms: false, mkt: false }, error: "", busy: false, done: null };
  var svc = function (id) { return (S.cfg && S.cfg.services || []).filter(function (s) { return s.id === id; })[0]; };
  var sname = function (s) { return s ? (lang() === "he" ? s.he : s.en || s.he) : ""; };

  function head(h, sub) { return '<h2 class="bp-h" tabindex="-1">' + h + (sub ? "<small>" + sub + "</small>" : "") + "</h2>"; }
  function err() { return S.error ? '<p class="bp-err" role="alert">' + esc(S.error) + "</p>" : ""; }
  function prog() { var l = L(); return '<ol class="bp-prog" style="grid-template-columns:repeat(5,1fr)">' + l.steps.map(function (s, i) { var n = i + 1; return '<li class="' + (n < S.step ? "done" : n === S.step ? "cur" : "") + '">' + s + "</li>"; }).join("") + "</ol>"; }
  function bar() { var l = L(); return '<div class="bp-bar">' + (S.step > 1 ? '<button type="button" class="bp-back" data-back><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' + l.back + "</button>" : "<span></span>") + '<span class="bp-stepno">' + l.stepOf.replace("{n}", S.step) + "</span></div>"; }

  function pickList(who, cur) {
    return '<div class="duo-pick"><p class="bp-label">' + (who === "a" ? L().you : L().friend) + '</p><div class="bp-chips">' + S.cfg.services.filter(function (s) { return !s.premiumOnly; }).map(function (s) {
      return '<button type="button" class="bp-chip' + (cur === s.id ? " on" : "") + '" data-pick="' + who + '" data-id="' + esc(s.id) + '">' + esc(sname(s)) + " · ₪" + s.price + "</button>";
    }).join("") + "</div></div>";
  }
  function step1() { var l = L(); return head(l.h1, "") + pickList("a", S.a) + pickList("b", S.b) + '<div class="my-row"><button type="button" class="bp-btn" data-go2' + (S.a && S.b ? "" : " disabled") + ">" + l.next + "</button></div>"; }
  function step2() {
    var l = L(), h = head(l.h2, l.h2s);
    if (S.days === null) return h + '<div class="bp-skel" style="height:200px"></div>';
    var open = S.days.filter(function (d) { return d.free > 0; });
    if (!open.length) return h + '<p class="bp-note">' + l.noDays + "</p>";
    return h + '<div class="bp-chips duo-days">' + open.map(function (d) { return '<button type="button" class="bp-chip' + (S.date === d.date ? " on" : "") + '" data-date="' + d.date + '">' + esc(fmt(d.date, { weekday: "short", day: "numeric", month: "numeric" })) + "</button>"; }).join("") + "</div>";
  }
  function step3() {
    var l = L(), h = head(l.h3, fmt(S.date, { weekday: "long", day: "numeric", month: "long" }) + " · " + l.h3s);
    if (S.slots === null) return h + '<div class="bp-skel" style="height:160px"></div>';
    if (!S.slots.length) return h + '<p class="bp-note">' + l.noTimes + "</p>";
    return h + err() + '<div class="bp-times" style="margin-top:16px">' + S.slots.map(function (x) { return '<button type="button" class="bp-time' + (S.start === x.start ? " on" : "") + '" data-start="' + x.start + '" data-label="' + x.label + '" data-second="' + x.second + '" dir="ltr">' + x.label + "</button>"; }).join("") + "</div>";
  }
  function person(who) {
    var l = L(), f = S.form, n = who === "a" ? f.an : f.bn, p = who === "a" ? f.ap : f.bp;
    return '<fieldset class="duo-person"><legend>' + (who === "a" ? l.you : l.friend) + " · " + esc(sname(svc(who === "a" ? S.a : S.b))) + '</legend><label class="bp-field">' + l.name + '<input name="' + who + 'n" maxlength="80" value="' + esc(n) + '"' + (who === "a" ? ' autocomplete="name"' : "") + '></label><label class="bp-field">' + l.phone + '<input name="' + who + 'p" type="tel" inputmode="tel" dir="ltr" maxlength="20" placeholder="050-0000000" value="' + esc(p) + '"' + (who === "a" ? ' autocomplete="tel"' : "") + "></label></fieldset>";
  }
  function step4() {
    var l = L(), f = S.form;
    return head(l.h4, "") + '<form class="bp-form" id="duoForm" novalidate>' + person("a") + person("b") + '<input name="website" tabindex="-1" autocomplete="off" class="bp-hp" aria-hidden="true">' +
      '<label class="bp-check"><input type="checkbox" name="terms"' + (f.terms ? " checked" : "") + "> <span>" + l.terms + "</span></label>" +
      '<label class="bp-check"><input type="checkbox" name="mkt"' + (f.mkt ? " checked" : "") + "> <span>" + l.mkt + "</span></label>" + err() + '<button class="bp-btn" type="submit">' + l.next + "</button></form>";
  }
  function step5() {
    var l = L(), f = S.form, sa = svc(S.a), sb = svc(S.b);
    return head(l.h5, "") + '<div class="bp-sum"><dl class="bp-dl"><dt>' + esc(f.an) + "</dt><dd>" + esc(sname(sa)) + ' · <bdi dir="ltr">' + S.label + "</bdi> · " + sa.durationMin + " " + l.min + "</dd><dt>" + esc(f.bn) + "</dt><dd>" + esc(sname(sb)) + ' · <bdi dir="ltr">' + S.second + "</bdi> · " + sb.durationMin + " " + l.min + "</dd><dt>" + esc(fmt(S.date, { weekday: "long", day: "numeric", month: "long" })) + '</dt><dd></dd><dt>' + l.total + '</dt><dd class="price">₪' + (Number(sa.price) + Number(sb.price)) + "</dd></dl></div>" +
      err() + '<div class="bp-confirm"><button type="button" class="bp-btn" data-confirm' + (S.busy ? " disabled" : "") + ">" + (S.busy ? l.sending : l.confirm) + "</button></div>";
  }
  function done() {
    var l = L(), d = S.done, link = location.origin + "/book/?booking=" + encodeURIComponent(d.tokenB);
    root.innerHTML = '<div class="bp-done"><div class="bp-ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h2>' + l.okT + '</h2><p class="bp-muted">' + l.okS + "</p>" +
      '<div class="bp-sum"><dl class="bp-dl"><dt>' + esc(S.form.an) + '</dt><dd><bdi dir="ltr">' + esc(d.a.time) + "</bdi></dd><dt>" + esc(S.form.bn) + '</dt><dd><bdi dir="ltr">' + esc(d.b.time) + "</bdi></dd><dt>" + l.total + '</dt><dd class="price">₪' + d.total + "</dd></dl></div>" +
      '<p class="bp-muted bp-small" style="text-align:start;margin-top:16px">' + l.his + '</p><div class="bp-linkbox"><input readonly dir="ltr" value="' + esc(link) + '"><button type="button" class="bp-btn ghost sm" data-copy>' + l.copy + "</button></div>" +
      '<div class="bp-row"><a class="bp-btn sm" href="/my/?booking=' + encodeURIComponent(d.tokenA) + '">✦ ' + l.myArea + '</a><a class="bp-btn ghost sm" href="/book/?booking=' + encodeURIComponent(d.tokenA) + '">' + l.mine + '</a><a class="bp-btn ghost sm" href="/">' + l.home + "</a></div></div>";
  }
  function render(anim) {
    if (S.done) return done();
    if (!S.cfg) { root.innerHTML = '<div class="bp-skel"></div>'; return; }
    var body = [null, step1, step2, step3, step4, step5][S.step]();
    root.innerHTML = prog() + '<section class="bp-panel' + (anim && !reduce ? " in-" + S.dir : "") + '">' + bar() + body + "</section>";
  }
  function go(n, dir) { S.step = n; S.dir = dir; S.error = ""; render(true); window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.pageYOffset - 70), behavior: reduce ? "auto" : "smooth" }); }
  var get = function (q) { return fetch(API + "/duo?" + q, { cache: "no-store" }).then(function (r) { return r.json(); }); };
  function loadDays() { S.days = null; get("a=" + S.a + "&b=" + S.b).then(function (d) { S.days = d.days || []; if (S.step === 2) render(); }).catch(function () { S.days = []; if (S.step === 2) render(); }); }
  function loadSlots() { S.slots = null; S.start = null; get("a=" + S.a + "&b=" + S.b + "&date=" + S.date).then(function (d) { S.slots = d.slots || []; if (S.step === 3) render(); }).catch(function () { S.slots = []; if (S.step === 3) render(); }); }

  root.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.hasAttribute("data-back")) go(S.step - 1, "back");
    else if (b.dataset.pick) { S[b.dataset.pick] = b.dataset.id; S.days = null; S.date = ""; render(); }
    else if (b.hasAttribute("data-go2")) { go(2, "fwd"); loadDays(); }
    else if (b.dataset.date) { S.date = b.dataset.date; loadSlots(); go(3, "fwd"); }
    else if (b.dataset.start) { S.start = Number(b.dataset.start); S.label = b.dataset.label; S.second = b.dataset.second; go(4, "fwd"); }
    else if (b.hasAttribute("data-confirm")) submit();
    else if (b.hasAttribute("data-copy")) { var i = root.querySelector(".bp-linkbox input"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.resolve()).then(function () { b.textContent = L().copied; }); }
  });
  root.addEventListener("submit", function (e) {
    e.preventDefault(); var f = e.target, l = L();
    S.form = { an: f.an.value.trim(), ap: f.ap.value.trim(), bn: f.bn.value.trim(), bp: f.bp.value.trim(), terms: f.terms.checked, mkt: f.mkt.checked, website: f.website.value };
    var F = S.form;
    if (F.an.length < 2 || F.bn.length < 2) S.error = l.e.name;
    else if (F.ap.replace(/\D/g, "").length < 9 || F.bp.replace(/\D/g, "").length < 9) S.error = l.e.phone;
    else if (F.ap.replace(/\D/g, "").slice(-9) === F.bp.replace(/\D/g, "").slice(-9)) S.error = l.e.same_phone;
    else if (!F.terms) S.error = l.e.terms;
    if (S.error) { render(); return; }
    go(5, "fwd");
  });
  var sending = false;
  function submit() {
    if (sending) return; sending = true; S.busy = true; S.error = ""; render();
    var F = S.form, l = L(), dev = read(DEV);
    fetch(API + "/duo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: S.date, start: S.start, a: { serviceId: S.a, name: F.an, phone: F.ap }, b: { serviceId: S.b, name: F.bn, phone: F.bp }, marketingConsent: !!F.mkt, terms: true, website: F.website || "", deviceToken: dev && /^[A-Za-z0-9_-]{30,64}$/.test(dev) ? dev : undefined, channel: window.castelChannel ? window.castelChannel() : undefined }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || "err"); return d; }); })
      .then(function (d) { sending = false; S.busy = false; if (d.deviceToken) store(DEV, d.deviceToken); store(MEM, JSON.stringify({ name: F.an, phone: F.ap })); S.done = d; render(); window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }); })
      .catch(function (x) { sending = false; S.busy = false; S.error = l.e[x.message] || l.e.err; if (x.message === "slot_taken") { loadSlots(); go(3, "back"); S.error = l.e.slot_taken; } render(); });
  }

  function applyLang(lg) {
    var h = document.documentElement; h.lang = lg; h.dir = lg === "en" ? "ltr" : "rtl";
    try { localStorage.setItem("castel-lang", lg); } catch (e) { /* ignore */ }
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === lg)); });
    document.querySelectorAll("[data-t]").forEach(function (el) { var k = el.getAttribute("data-t"); if (T[lg][k]) el.textContent = T[lg][k]; });
    render();
  }
  document.querySelectorAll("[data-lang]").forEach(function (b) { b.addEventListener("click", function () { applyLang(b.dataset.lang); }); });
  applyLang(lang());
  fetch(API + "/config", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) { S.cfg = d.open ? d : { services: [] }; render(); }).catch(function () { S.cfg = { services: [] }; render(); });
})();
