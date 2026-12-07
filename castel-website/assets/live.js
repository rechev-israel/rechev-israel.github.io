/* il.cutzz · live status on the homepage — real data only:
   open / closed / vacation / opening soon (Asia/Jerusalem, from the shop's hours and closures),
   the nearest genuinely free appointment, times freed by recent cancellations, and the owner's arrival text. */
(function () {
  "use strict";
  var API = "https://castel-studio-delta.vercel.app/api/public/booking/status";
  var box = document.getElementById("liveShop"), arr = document.getElementById("arrInfo");
  if (!box && !arr) return;
  var data = null;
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
  function render() {
    if (!data) return;
    var h = he(), b = data.business, out = "";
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
  fetch(API, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { data = d; render(); }).catch(function () { /* the page works without it */ });
  // re-render on language switch
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
