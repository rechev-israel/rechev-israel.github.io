/* il.cutzz · live status on the homepage — real data only:
   open / closed / vacation / opening soon (Asia/Jerusalem, from the shop's hours and closures),
   the nearest genuinely free appointment, times freed by recent cancellations, and the owner's arrival text. */
(function () {
  "use strict";
  var API = "https://castel-studio-delta.vercel.app/api/public/booking/status";
  var box = document.getElementById("liveShop"), arr = document.getElementById("arrInfo"), fn = document.getElementById("freeNow");
  if (!box && !arr && !fn) return;
  var data = null, me = null, PORTAL = API.replace("/booking/status", "/portal");
  function device() { try { var d = localStorage.getItem("castel.booking.device"); return d && /^[A-Za-z0-9_-]{30,64}$/.test(d) ? d : ""; } catch (e) { return ""; } }
  function firstSeen() { try { return localStorage.getItem("castel.firstVisitHint") === "x"; } catch (e) { return true; } }
  var he = function () { return document.documentElement.lang !== "en"; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function today(offset) { var d = new Date(Date.now() + (offset || 0) * 864e5); return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(d); }
  function when(date, time) {
    var h = he();
    if (date === today(0)) return (h ? "היום ב־" : "today at ") + time;
    if (date === today(1)) return (h ? "מחר ב־" : "tomorrow at ") + time;
    var d = new Intl.DateTimeFormat(h ? "he-IL" : "en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "numeric" }).format(new Date(date + "T12:00:00Z"));
    return d + (h ? " ב־" : " at ") + time;
  }
  function link(x) { return "/book/?service=" + encodeURIComponent(x.serviceId) + "&date=" + encodeURIComponent(x.date); }
  // One personal line (known device) or one first-visit hint (new visitor). Nothing more, booking stays first.
  function personal() {
    var h = he();
    if (me) {
      var hi = (h ? "שלום" : "Hi") + (me.firstName ? " " + esc(me.firstName) : "");
      if (me.next) return '<a class="lv-me" href="/my/"><b>' + hi + "</b><span>" + (h ? "התור הבא שלך: " : "Your next appointment: ") + esc(when(me.next.date, me.next.time)) + "</span></a>";
      if (me.nextCut && me.nextCut.due) return '<a class="lv-me" href="/book/"><b>' + hi + "</b><span>" + (h ? "עברו " + me.nextCut.weeksSince + " שבועות מהתספורת האחרונה. אולי הגיע הזמן להתחדש?" : "It's been " + me.nextCut.weeksSince + " weeks since your last cut. Time for a fresh one?") + "</span></a>";
      return '<a class="lv-me" href="/my/"><b>' + hi + "</b><span>MY il.cutzz</span></a>";
    }
    if (!device() && !firstSeen()) return '<p class="lv-first"><b>' + (h ? "ביקור ראשון?" : "First visit?") + "</b> " + (h ? "בוחרים שירות, בוחרים שעה פנויה, ומקבלים אישור. אנחנו ביריחו 12/2, אשקלון." : "Pick a service, pick a free time, get a confirmation. We're at Yericho 12/2, Ashkelon.") + ' <button type="button" class="lv-x" data-lv-x aria-label="' + (h ? "סגירה" : "Close") + '">✕</button></p>';
    return "";
  }
  function render() {
    if (!data && !me) return;
    var h = he(), b = data && data.business, out = personal();
    if (!data) { if (box) { box.innerHTML = out; box.hidden = !out; } return; }
    // "פנוי היום": a real free time today (or tomorrow) for the service people book most, right under the hero.
    if (fn) {
      var x = data.popular || data.nearest, day = x && (x.date === today(0) ? 0 : x.date === today(1) ? 1 : -1);
      if (x && day >= 0) {
        fn.href = link(x);
        fn.innerHTML = '<i aria-hidden="true"></i><span>' + (h ? "יש תור פנוי " + (day ? "מחר" : "היום") + " ב־" : "Free " + (day ? "tomorrow" : "today") + " at ") + '<b dir="ltr">' + esc(x.time) + "</b></span><em>" + (h ? "לקביעה ←" : "Book →") + "</em>";
        fn.setAttribute("aria-label", (h ? "יש תור פנוי " + (day ? "מחר" : "היום") + " ב־" : "Free " + (day ? "tomorrow" : "today") + " at ") + x.time + (h ? ", לקביעת תור" : ", book now"));
        fn.hidden = false;
      } else fn.hidden = true;
      var gl = document.getElementById("gateLive"), nx = data.nearest || x;
      if (gl) { fn.hidden = true; gl.innerHTML = nx ? '<i aria-hidden="true"></i><a href="' + link(nx) + '">' + (h ? "התור הפנוי הקרוב: " : "Next free: ") + esc(when(nx.date, nx.time)) + "</a>" : ""; }
    }
    if (b) {
      var label = { open: h ? "פתוח עכשיו" : "Open now", closed: h ? "סגור כרגע" : "Closed now", vacation: h ? "בחופשה" : "On vacation", opening_soon: h ? "פתיחה בקרוב" : "Opening soon" }[b.status];
      var sub = b.status === "open" && b.until ? (h ? "עד " : "until ") + b.until.time
        : b.status === "vacation" && b.until ? (h ? "חוזרים " : "back ") + when(b.until.date, b.until.time)
        : b.nextOpen ? (h ? "נפתח " : "opens ") + when(b.nextOpen.date, b.nextOpen.time) : "";
      out += '<p class="lv-status lv-' + b.status + '"><i aria-hidden="true"></i><b>' + label + "</b>" + (sub ? "<span> · " + esc(sub) + "</span>" : "") + "</p>";
    }
    if (data.nearest) out += '<a class="lv-next" href="' + link(data.nearest) + '"><span>' + (h ? "התור הפנוי הקרוב ביותר" : "Nearest free appointment") + "</span><b>" + esc(when(data.nearest.date, data.nearest.time)) + "</b></a>";
    if (data.lastMinute && data.lastMinute.length) {
      out += '<div class="lv-last"><p>' + (h ? "התפנו עכשיו" : "Just opened up") + '</p><div class="lv-chips">' + data.lastMinute.map(function (x) {
        return '<a class="lv-chip" href="' + link(x) + '">' + esc(when(x.date, x.time)) + "</a>";
      }).join("") + "</div></div>";
    }
    if (box) { box.innerHTML = out; box.hidden = !out; }
    if (arr && data.arrival) {
      var a = data.arrival, k = h ? "he" : "en", rows = [[h ? "כניסה" : "Entrance", a.entrance[k]], [h ? "חניה" : "Parking", a.parking[k]], [h ? "חשוב לדעת" : "Good to know", a.notes[k]]].filter(function (r) { return r[1]; });
      arr.innerHTML = rows.length ? '<dl class="arr-dl">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>" : "";
      arr.hidden = !rows.length;
    }
  }
  if (box) box.addEventListener("click", function (e) { if (e.target.closest("[data-lv-x]")) { try { localStorage.setItem("castel.firstVisitHint", "x"); } catch (x) { /* ignore */ } render(); } });
  if (device()) fetch(PORTAL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "glance", device: device() }) })
    .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && !d.error) { me = d; render(); } }).catch(function () { /* optional */ });
  fetch(API, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { data = d; render(); }).catch(function () { /* the page works without it */ });
  // re-render on language switch
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
