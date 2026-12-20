/* =====================================================================
   il.cutzz · סטטיסטיקה + עוגיות
   ספירה כללית: רק שם אירוע מרשימה סגורה + נתיב העמוד, בלי מזהה.
   עוגייה (castel_vid): רק אחרי "מאשר/ת" — מזהה אקראי שנשלח למערכת של il.cutzz בלבד (נשמר שם מוצפן).
   בלי פרסום, בלי חברות חיצוניות, בלי פרטים אישיים.
   ===================================================================== */
(function () {
  "use strict";
  var URL_ = window.CASTEL_EVENTS_URL || "https://castel-studio-delta.vercel.app/api/public/events";
  if (navigator.doNotTrack === "1") return;
  var LOCAL = /localhost|127\.0\.0\.1/.test(location.hostname);
  var sent = {};
  // ── cookie consent ──
  function getC(k) { var m = document.cookie.match(new RegExp("(?:^|; )" + k + "=([^;]*)")); return m ? m[1] : ""; }
  function setC(k, v, days) { document.cookie = k + "=" + v + "; Max-Age=" + days * 86400 + "; Path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); }
  function consent() { return getC("castel_consent"); }
  function vid() {
    if (consent() !== "yes") return "";
    var v = getC("castel_vid");
    if (!/^[a-z0-9]{16,40}$/.test(v)) {
      var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a);
      v = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      setC("castel_vid", v, 365);
    }
    return v;
  }
  var EN = function () { return (document.documentElement.lang || "").indexOf("en") === 0; };
  function banner() {
    if (document.getElementById("ck-bar")) return;
    if (!document.getElementById("ck-css")) {
      var st = document.createElement("style"); st.id = "ck-css";
      st.textContent = "#ck-bar{position:fixed;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:200;max-width:560px;margin-inline:auto;padding:16px 18px;border-radius:22px;border:1px solid rgba(255,255,255,.14);background:rgba(14,14,16,.92);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);color:#f3efe8;font:14px/1.55 inherit;box-shadow:0 20px 50px -20px rgba(0,0,0,.7)}" +
        "#ck-bar p{margin:0 0 12px}#ck-bar a{color:#c6a477}#ck-bar .ck-row{display:flex;gap:8px;flex-wrap:wrap}" +
        "#ck-bar button{flex:1 1 140px;min-height:44px;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit}" +
        "#ck-bar button.ck-yes{background:linear-gradient(135deg,#d9bc8f,#a8844f);color:#0b0b0b;border-color:transparent}" +
        "html[data-theme=light] #ck-bar{background:rgba(250,248,244,.95);color:#1a1a1a;border-color:rgba(0,0,0,.1)}html[data-theme=light] #ck-bar button{border-color:rgba(0,0,0,.18)}";
      document.head.appendChild(st);
    }
    var en = EN(), pre = /\/(book|my|style|duo|gift|model|academy|privacy|accessibility)\//.test(location.pathname) ? "../" : "";
    var d = document.createElement("div"); d.id = "ck-bar"; d.setAttribute("role", "dialog"); d.setAttribute("aria-live", "polite");
    d.setAttribute("aria-label", en ? "Cookies" : "עוגיות");
    d.innerHTML = "<p>" + (en
      ? "🍪 We use our own cookie to see how many people visit and where they get stuck when booking — so we can improve. No ads, no outside companies. <a href=\"" + pre + "privacy/\">Privacy</a>"
      : "🍪 אנחנו משתמשים בעוגייה שלנו כדי לראות כמה אנשים נכנסים ואיפה נתקעים בקביעת תור — כדי לשפר. בלי פרסומות ובלי חברות חיצוניות. <a href=\"" + pre + "privacy/\">פרטיות</a>") +
      "</p><div class=\"ck-row\"><button type=\"button\" class=\"ck-yes\">" + (en ? "Accept" : "מאשר/ת") + "</button><button type=\"button\" class=\"ck-no\">" + (en ? "Essential only" : "רק הכרחי") + "</button></div>";
    d.querySelector(".ck-yes").onclick = function () { setC("castel_consent", "yes", 365); d.remove(); sent = {}; ev("page_view", true); };
    d.querySelector(".ck-no").onclick = function () { setC("castel_consent", "no", 365); setC("castel_vid", "", -1); d.remove(); };
    document.body.appendChild(d);
  }
  window.CastelCookies = { open: function () { var b = document.getElementById("ck-bar"); if (b) b.remove(); banner(); }, state: consent };
  var showBanner = function () { if (!consent()) setTimeout(banner, 1200); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showBanner); else showBanner();
  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-cookie-settings]"); if (t) { e.preventDefault(); window.CastelCookies.open(); } });
  var path = location.pathname.replace(/index\.html$/, "") || "/";
  function ev(n, once) {
    if (once && sent[n]) return; sent[n] = 1;
    var o = { n: n, p: path }, v = vid(); if (v) o.v = v;
    if (LOCAL && !window.CASTEL_TRACK_TEST) return;
    var body = JSON.stringify(o);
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
