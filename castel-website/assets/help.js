/* =====================================================================
   il.cutzz · עזרה: שאלות נפוצות, עוזר חכם (מבוסס כללים), מחשבון מחיר והשוואת שירותים
   כל המחירים, הזמנים והמדיניות נטענים בזמן אמת ממערכת התורים. אין נתונים מומצאים.
   העוזר לא קובע תורים בעצמו: הוא מציג שעות פנויות אמיתיות ומעביר לעמוד קביעת התור.
   ===================================================================== */
(function () {
  "use strict";
  var BASE = "https://castel-studio-delta.vercel.app/api/public/booking";
  var sec = document.getElementById("help");
  if (!sec) return;
  var he = function () { return document.documentElement.lang !== "en"; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var ADDR = { he: "יריחו 12/2, אשקלון", en: "Jericho Street 12/2, Ashkelon" };
  var WAZE = "https://waze.com/ul?q=%D7%99%D7%A8%D7%99%D7%97%D7%95%2012%20%D7%90%D7%A9%D7%A7%D7%9C%D7%95%D7%9F&navigate=yes";
  var C = null; // live booking config

  var T = {
    he: {
      faqH: "שאלות נפוצות", asstH: "להב, העוזר הדיגיטלי של il.cutzz", asstSub: "שאלו על מחירים, תורים פנויים, ביטולים או הגעה. התשובות מבוססות על הנתונים האמיתיים של המספרה.", ph: "למשל: מתי יש תור פנוי?", ask: "שאל",
      chips: ["מתי יש תור פנוי?", "כמה עולה תספורת?", "איך מבטלים תור?", "איפה אתם?"], estH: "מחשבון מחיר", estSub: "בחרו שירותים וראו מחיר וזמן משוערים.", total: "סה״כ", dur: "זמן משוער", min: "דק׳", cmpH: "השוואת שירותים", svc: "שירות", price: "מחיר", time: "זמן", prem: "פרימיום", bookThis: "לקביעת תור",
      loading: "טוען…", noFree: "לא מצאתי כרגע תורים פנויים בימים הקרובים. אפשר להצטרף לרשימת המתנה ב־MY il.cutzz.", free: "התורים הפנויים הקרובים ל{s}:", bookAt: "לקביעת התור",
      prices: "המחירים העדכניים:", cancel: "אפשר לבטל או לשנות תור דרך MY il.cutzz או הקישור שקיבלתם, עד {h} שעות לפני התור. אחר כך — בטלפון {p}.", late: "חשוב לדעת: ", where: "אנחנו ב{a}.", nav: "ניווט ב־Waze", call: "אפשר להתקשר: ", howBook: "קובעים תור אונליין: בוחרים שירות, יום ושעה פנויים, ומקבלים אישור. ", book: "לקביעת תור", my: "ב־MY il.cutzz רואים את התורים, המועדון וההטבות שלכם.", myGo: "ל־MY il.cutzz",
      fallback: "לא בטוח שהבנתי 🙂 אפשר לשאול על: מחירים, תורים פנויים, ביטול, הגעה, או ליצור קשר בטלפון {p}.", closed: "קביעת התורים אונליין סגורה כרגע.",
      q: [["איך קובעים תור?", "book"], ["עד מתי אפשר לבטל או לשנות?", "cancel"], ["מה המחירים?", "price"], ["איפה המספרה?", "where"], ["מה זה MY il.cutzz?", "my"], ["מה קורה אם מאחרים?", "late"]]
    },
    en: {
      faqH: "FAQ", asstH: "Lahav, il.cutzz digital assistant", asstSub: "Ask about prices, free times, cancellations or getting here. Answers come from the shop's real data.", ph: "e.g. When is the next free slot?", ask: "Ask",
      chips: ["When is the next free slot?", "How much is a haircut?", "How do I cancel?", "Where are you?"], estH: "Price estimator", estSub: "Pick services to see an estimated price and time.", total: "Total", dur: "Estimated time", min: "min", cmpH: "Compare services", svc: "Service", price: "Price", time: "Time", prem: "Premium", bookThis: "Book",
      loading: "Loading…", noFree: "No free slots in the coming days right now. You can join the waitlist in MY il.cutzz.", free: "Next free times for {s}:", bookAt: "Book this time",
      prices: "Current prices:", cancel: "You can cancel or change through MY il.cutzz or your booking link, up to {h} hours before. After that — call {p}.", late: "Good to know: ", where: "We're at {a}.", nav: "Navigate with Waze", call: "Call us: ", howBook: "Book online: choose a service, a free day and time, and get a confirmation. ", book: "Book now", my: "MY il.cutzz shows your appointments, club and rewards.", myGo: "Open MY il.cutzz",
      fallback: "Not sure I understood 🙂 You can ask about prices, free times, cancelling, directions, or call {p}.", closed: "Online booking is closed right now.",
      q: [["How do I book?", "book"], ["Until when can I cancel or change?", "cancel"], ["What are the prices?", "price"], ["Where is the shop?", "where"], ["What is MY il.cutzz?", "my"], ["What if I'm late?", "late"]]
    }
  };
  var L = function () { return T[he() ? "he" : "en"]; };
  var phone = function () { return C && C.phone ? C.phone : "055-571-1239"; };
  var svcName = function (s) { return he() ? s.he : s.en || s.he; };
  var regular = function () { return (C && C.services || []).filter(function (s) { return !s.premiumOnly; }); };
  var money = function (n) { return "₪" + Number(n).toLocaleString(he() ? "he-IL" : "en-US"); };

  function answer(kind) {
    var l = L(), p = esc(phone());
    if (!C) return "<p>" + l.loading + "</p>";
    if (kind === "price" && !C.services.length) return "<p>" + (C.open ? "" : l.closed + " ") + l.call + '<a href="tel:' + p + '">' + p + "</a></p>";
    if (kind === "price") return "<p>" + l.prices + "</p><ul>" + C.services.map(function (s) { return "<li>" + esc(svcName(s)) + " — <b>" + money(s.price) + "</b> · " + s.durationMin + " " + l.min + (s.premiumOnly ? " · " + l.prem : "") + "</li>"; }).join("") + "</ul>";
    if (kind === "cancel") return "<p>" + esc(l.cancel.replace("{h}", Math.round((C.cancelNoticeMin || 0) / 60)).replace("{p}", phone())) + '</p><a class="hp-link" href="/my/">' + l.myGo + "</a>";
    if (kind === "late") { var n = he() ? C.note && C.note.he : (C.note && (C.note.en || C.note.he)); return n ? "<p>" + l.late + esc(n) + "</p>" : "<p>" + l.call + '<a href="tel:' + p + '">' + p + "</a></p>"; }
    if (kind === "where") return "<p>" + esc(l.where.replace("{a}", he() ? ADDR.he : ADDR.en)) + '</p><a class="hp-link" href="' + WAZE + '" target="_blank" rel="noopener">' + l.nav + "</a>";
    if (kind === "book") return "<p>" + (C.open ? l.howBook : l.closed) + '</p><a class="hp-link" href="/book/" data-book>' + l.book + "</a>";
    if (kind === "my") return "<p>" + l.my + '</p><a class="hp-link" href="/my/">' + l.myGo + "</a>";
    if (kind === "phone") return "<p>" + l.call + '<a href="tel:' + p + '">' + p + "</a></p>";
    return "<p>" + esc(l.fallback.replace("{p}", phone())) + "</p>";
  }
  function intent(q) {
    q = q.toLowerCase();
    if (/פנוי|מתי|זמין|היום|מחר|free|avail|slot|when|today|tomorrow/.test(q)) return "free";
    if (/מחיר|עולה|כמה|₪|שקל|price|cost|how much/.test(q)) return "price";
    if (/ביטול|בטל|לשנות|שינוי|להזיז|cancel|change|resched/.test(q)) return "cancel";
    if (/איחור|מאחר|late/.test(q)) return "late";
    if (/איפה|כתובת|הגעה|חניה|וויז|waze|where|address|direction|park/.test(q)) return "where";
    if (/טלפון|להתקשר|phone|call/.test(q)) return "phone";
    if (/my|אזור אישי|מועדון|club/.test(q)) return "my";
    if (/לקבוע|תור|book|appoint/.test(q)) return "book";
    return "";
  }
  function freeTimes(q, out) {
    var l = L(), list = regular();
    if (!C || !list.length) { out.innerHTML = answer(""); return; }
    if (!C.open) { out.innerHTML = "<p>" + l.closed + "</p>"; return; }
    var svc = list.filter(function (s) { var n = (s.he + " " + s.en).toLowerCase(); return n.split(/\s+/).some(function (w) { return w.length > 2 && q.toLowerCase().indexOf(w) >= 0; }); })[0] || list.filter(function (s) { return /תיספורת גבר|תספורת גבר/.test(s.he); })[0] || list[0];
    out.innerHTML = "<p>" + l.loading + "</p>";
    fetch(BASE + "/days?serviceId=" + encodeURIComponent(svc.id) + "&staffId=any&slots=1").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var slots = [];
      (d && d.days || []).some(function (day) { (day.slots || []).forEach(function (s) { if (slots.length < 6) slots.push({ date: day.date, label: s.label }); }); return slots.length >= 6; });
      if (!slots.length) { out.innerHTML = "<p>" + l.noFree + '</p><a class="hp-link" href="/my/">' + l.myGo + "</a>"; return; }
      var dl = function (iso) { return new Date(iso + "T12:00:00").toLocaleDateString(he() ? "he-IL" : "en-GB", { weekday: "short", day: "numeric", month: "numeric" }); };
      out.innerHTML = "<p>" + esc(l.free.replace("{s}", svcName(svc))) + '</p><div class="hp-slots">' + slots.map(function (s) {
        return '<a class="hp-slot" href="/book/?service=' + encodeURIComponent(svc.id) + "&date=" + s.date + '" data-book>' + esc(dl(s.date)) + ' · <b dir="ltr">' + s.label + "</b></a>";
      }).join("") + "</div>";
    }).catch(function () { out.innerHTML = answer(""); });
  }
  function ask(q) {
    q = String(q || "").trim(); if (!q) return;
    var log = sec.querySelector(".hp-log");
    var me = document.createElement("div"); me.className = "hp-msg me"; me.textContent = q; log.appendChild(me);
    var bot = document.createElement("div"); bot.className = "hp-msg bot"; log.appendChild(bot);
    // same answers and typing pause as the floating chat; the simple answers below stay as a fallback
    if (window.IlChat) { bot.innerHTML = window.IlChat.dots(); log.scrollTop = log.scrollHeight; window.IlChat.answer(q).then(function (h) { bot.innerHTML = h; log.scrollTop = log.scrollHeight; }); return; }
    var k = intent(q);
    if (k === "free") freeTimes(q, bot); else bot.innerHTML = answer(k);
    log.scrollTop = log.scrollHeight;
  }

  function render() {
    var l = L(), sel = {};
    sec.querySelectorAll("[data-est]:checked").forEach(function (c) { sel[c.value] = true; });
    var svcs = C ? C.services : [];
    var h = '<div class="hp-grid">' +
      '<div class="hp-card hp-asst"><h3>' + l.asstH + '</h3><p class="hp-muted">' + l.asstSub + '</p><div class="hp-log" aria-live="polite"></div><div class="hp-chips">' + l.chips.map(function (c) { return '<button type="button" class="hp-chip" data-ask="' + esc(c) + '">' + esc(c) + "</button>"; }).join("") + '</div><form class="hp-form"><input name="q" maxlength="200" placeholder="' + esc(l.ph) + '" aria-label="' + esc(l.ph) + '" autocomplete="off"><button type="submit" class="btn sm">' + l.ask + "</button></form></div>" +
      '<div class="hp-card"><h3>' + l.faqH + "</h3>" + l.q.map(function (x) { return '<details class="hp-faq"><summary>' + esc(x[0]) + '</summary><div class="hp-ans" data-faq="' + x[1] + '"></div></details>'; }).join("") + "</div>";
    if (svcs.length) {
      h += '<div class="hp-card"><h3>' + l.estH + '</h3><p class="hp-muted">' + l.estSub + "</p>" + svcs.map(function (s) {
        return '<label class="hp-est"><input type="checkbox" data-est value="' + esc(s.id) + '"' + (sel[s.id] ? " checked" : "") + "><span>" + esc(svcName(s)) + "</span><b>" + money(s.price) + "</b></label>";
      }).join("") + '<div class="hp-total" aria-live="polite"></div></div>' +
        '<div class="hp-card"><h3>' + l.cmpH + '</h3><div class="hp-tbl" role="table"><div class="hp-tr hp-th" role="row"><span role="columnheader">' + l.svc + '</span><span role="columnheader">' + l.time + '</span><span role="columnheader">' + l.price + "</span><span></span></div>" + svcs.map(function (s) {
          return '<div class="hp-tr" role="row"><span role="cell">' + esc(svcName(s)) + (s.premiumOnly ? ' <i class="hp-prem">' + l.prem + "</i>" : "") + '</span><span role="cell">' + s.durationMin + " " + l.min + '</span><span role="cell">' + money(s.price) + '</span><a class="hp-link" href="/book/?service=' + encodeURIComponent(s.id) + '" data-book>' + l.bookThis + "</a></div>";
        }).join("") + "</div></div>";
    }
    h += "</div>";
    var keep = sec.querySelector(".hp-log") ? sec.querySelector(".hp-log").innerHTML : "";
    document.getElementById("hpBody").innerHTML = h;
    sec.querySelector(".hp-log").innerHTML = keep;
    sec.querySelectorAll("[data-faq]").forEach(function (el) { el.innerHTML = answer(el.dataset.faq); });
    total();
  }
  function total() {
    var l = L(), box = sec.querySelector(".hp-total"); if (!box || !C) return;
    var picked = C.services.filter(function (s) { return sec.querySelector('[data-est][value="' + s.id + '"]:checked'); });
    if (!picked.length) { box.innerHTML = ""; return; }
    var p = picked.reduce(function (a, s) { return a + Number(s.price); }, 0) + (picked.some(function (s) { return s.premiumOnly; }) ? Number(C.premiumSurcharge || 0) : 0);
    var m = picked.reduce(function (a, s) { return a + s.durationMin; }, 0);
    box.innerHTML = "<span>" + l.total + ": <b>" + money(p) + "</b></span><span>" + l.dur + ": <b>" + m + " " + l.min + '</b></span><a class="btn sm" href="/book/?service=' + encodeURIComponent(picked[0].id) + '" data-book>' + l.book + "</a>";
  }

  sec.addEventListener("click", function (e) { var c = e.target.closest("[data-ask]"); if (c) ask(c.dataset.ask); });
  sec.addEventListener("submit", function (e) { if (!e.target.closest(".hp-form")) return; e.preventDefault(); var i = e.target.q; ask(i.value); i.value = ""; });
  sec.addEventListener("change", function (e) { if (e.target.closest("[data-est]")) total(); });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  render();
  fetch(BASE + "/config").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && typeof d === "object") { if (!Array.isArray(d.services)) d.services = []; C = d; render(); } }).catch(function () { /* FAQ stays with phone fallback */ });
})();
