/* =====================================================================
   il.cutzz · סטטיסטיקה אנונימית
   סופר רק שם אירוע מרשימה סגורה + נתיב העמוד. בלי עוגיות, בלי מזהה, בלי פרטים אישיים.
   ===================================================================== */
(function () {
  "use strict";
  var URL_ = "https://castel-studio-delta.vercel.app/api/public/events";
  if (navigator.doNotTrack === "1" || /localhost|127\.0\.0\.1/.test(location.hostname)) return;
  var sent = {};
  var path = location.pathname.replace(/index\.html$/, "") || "/";
  function ev(n, once) {
    if (once && sent[n]) return; sent[n] = 1;
    var body = JSON.stringify({ n: n, p: path });
    try { if (navigator.sendBeacon && navigator.sendBeacon(URL_, new Blob([body], { type: "text/plain" }))) return; } catch (e) { /* fall back */ }
    try { fetch(URL_, { method: "POST", body: body, keepalive: true, mode: "no-cors", headers: { "Content-Type": "text/plain" } }); } catch (e) { /* ignore */ }
  }
  ev("page_view", true);
  if (path === "/my/") ev("my_open", true);
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("a,button");
    if (!t) return;
    var href = t.getAttribute("href") || "";
    if (/wa\.me|whatsapp/.test(href)) ev("wa_click");
    else if (/^tel:/.test(href)) ev("call_click");
    else if (t.matches(".cm-story")) ev("story_open");
    else if (t.matches(".cm-opt")) ev("poll_vote");
    else if (t.matches(".hp-chip")) ev("help_ask");
  }, true);
  document.addEventListener("submit", function (e) { if (e.target.closest && e.target.closest(".hp-form")) ev("help_ask"); }, true);
  // Booking funnel: read the visible step number ("שלב N מתוך …") and the success seal — no form data is read.
  if (path === "/book/") {
    var root = document.querySelector("main") || document.body;
    var STEP = { 1: "book_open", 2: "book_service", 4: "book_time", 5: "book_details" };
    var check = function () {
      var s = root.querySelector(".bp-stepno"), m = s && /(\d+)/.exec(s.textContent || "");
      if (m && STEP[m[1]]) ev(STEP[m[1]], true);
      if (root.querySelector(".bp-ok")) ev("book_done", true);
    };
    new MutationObserver(check).observe(root, { childList: true, subtree: true });
    check();
  }
})();
