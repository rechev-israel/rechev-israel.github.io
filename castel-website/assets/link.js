/* il.cutzz · link in bio: live "free today" + channel */
(function () {
  "use strict";
  var API = "https://castel-studio-delta.vercel.app/api/public/booking";
  var box = document.querySelector("[data-slots]");
  function today() { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch (e) { return ""; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function more(txt) { return '<a class="lk-more" href="/book/">' + txt + "</a>"; }
  // Arrived on the link page without a known source → count bookings from here as "link in bio".
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href^='/book/'],a[href^='/duo/']");
    if (!a) return;
    try { if (!window.castelChannel || window.castelChannel() === "direct") localStorage.setItem("castel.ch", JSON.stringify({ c: "link", t: Date.now() })); } catch (x) { /* private mode */ }
  });
  if (!window.fetch) return;
  fetch(API + "/config").then(function (r) { return r.json(); }).then(function (d) {
    var pl = document.querySelector("[data-prices]");
    if (pl) pl.innerHTML = (d.services || []).length ? '<table class="sp-pl"><tbody>' + d.services.map(function (s) { return "<tr><td>" + esc(s.he) + " <small>· " + esc(s.durationMin) + " דק׳</small></td><td>₪" + esc(s.price) + "</td></tr>"; }).join("") + "</tbody></table>" : more("למחירון ולקביעת תור ←");
    var day = today();
    if (!box) return;
    if (!d.open || !d.dates || d.dates[0] !== day) { box.innerHTML = '<span class="lk-muted">היום אין תורים פנויים.</span> ' + more("לתורים הקרובים ←"); return; }
    var want = box.getAttribute("data-slots") || "ספורת"; // which service this page is about
    var svc = (d.services || []).filter(function (s) { return !s.premiumOnly && s.he.indexOf(want) >= 0; })[0] || (d.services || []).filter(function (s) { return !s.premiumOnly; })[0];
    if (!svc) { box.innerHTML = more("לקביעת תור ←"); return; }
    return fetch(API + "/slots?serviceId=" + encodeURIComponent(svc.id) + "&staffId=any&date=" + day).then(function (r) { return r.json(); }).then(function (s) {
      var list = (s.slots || []).filter(function (x) { return !x.premium; }).slice(0, 8);
      if (!list.length) { box.innerHTML = '<span class="lk-muted">היום מלא.</span> ' + more("לתורים הקרובים ←"); return; }
      box.innerHTML = list.map(function (x) { return '<a class="lk-slot" href="/book/?service=' + encodeURIComponent(svc.id) + "&date=" + day + "&start=" + Number(x.start) + '">' + esc(x.label) + "</a>"; }).join("") +
        '<span class="lk-muted" style="flex-basis:100%">' + esc(svc.he) + " · ₪" + esc(svc.price) + "</span>";
    });
  }).catch(function () { box.innerHTML = more("לקביעת תור ←"); });
})();
