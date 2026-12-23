/* =====================================================================
   il.cutzz · סטטיסטיקה + עוגיות
   ספירה כללית: רק שם אירוע מרשימה סגורה + נתיב העמוד, בלי מזהה.
   עוגייה (castel_vid): רק אחרי "מאשר/ת" — מזהה אקראי שנשלח למערכת של il.cutzz בלבד (נשמר שם מוצפן).
   Google Ads (רק אם הוגדר GADS_ID, ורק אחרי "מאשר/ת"): תג Google נטען כדי לספור תורים שהגיעו ממודעות.
   בלי "מאשר/ת" — שום דבר של Google לא נטען. בלי פרטים אישיים (שם/טלפון לא נשלחים לאף אחד).
   ===================================================================== */
(function () {
  "use strict";
  var URL_ = window.CASTEL_EVENTS_URL || "https://castel-studio-delta.vercel.app/api/public/events";
  if (navigator.doNotTrack === "1") return;
  var LOCAL = /localhost|127\.0\.0\.1/.test(location.hostname);
  var sent = {};
  // ── Where did this visitor come from? (first-party; a channel NAME only, never an ID; sent only with a booking) ──
  // Last non-direct touch is kept for 14 days so "saw it on Instagram, booked 2 days later" still counts.
  var CHS = ["google-ads", "google-maps", "google", "instagram", "tiktok", "facebook", "whatsapp", "story", "link"];
  var ALIAS = { ig: "instagram", insta: "instagram", tt: "tiktok", maps: "google-maps", gbp: "google-maps", gmb: "google-maps", fb: "facebook", wa: "whatsapp", ads: "google-ads", bio: "link" };
  function detectChannel() {
    var q = new URLSearchParams(location.search), s = (q.get("src") || "").toLowerCase();
    s = ALIAS[s] || s;
    if (CHS.indexOf(s) >= 0) return s;
    if (q.get("gclid") || q.get("gbraid") || q.get("wbraid")) return "google-ads";
    var us = (q.get("utm_source") || "").toLowerCase(), um = (q.get("utm_medium") || "").toLowerCase();
    if (us) {
      if (/google/.test(us)) return /cpc|ppc|paid|ads/.test(um) ? "google-ads" : "google";
      if (/^(ig|instagram)/.test(us)) return "instagram";
      if (/tiktok/.test(us)) return "tiktok";
      if (/^(fb|facebook|meta)/.test(us)) return "facebook";
      if (/whatsapp|^wa$/.test(us)) return "whatsapp";
    }
    var r = ""; try { r = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) { r = ""; }
    if (!r || r === location.hostname) return "";
    if (/(^|\.)instagram\.com$/.test(r)) return "instagram";
    if (/(^|\.)tiktok\.com$/.test(r)) return "tiktok";
    if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(r)) return "facebook";
    if (/(^|\.)whatsapp\.(com|net)$/.test(r)) return "whatsapp";
    if (/(^|\.)google\.[a-z.]+$/.test(r)) return "google";
    return "";
  }
  (function () {
    var c = detectChannel();
    try { if (c) localStorage.setItem("castel.ch", JSON.stringify({ c: c, t: Date.now() })); } catch (e) { /* private mode */ }
  })();
  window.castelChannel = function () {
    try { var v = JSON.parse(localStorage.getItem("castel.ch") || "null"); if (v && CHS.indexOf(v.c) >= 0 && Date.now() - v.t < 14 * 86400000) return v.c; } catch (e) { /* ignore */ }
    return "direct";
  };
  // ── Google Ads (owner's account). Empty = off. The ID is public (it appears in every site using a Google tag). ──
  var GADS_ID = "AW-18647057132"; // Google Ads (il.cutzz)
  var GADS_LABEL = "01Q0COKistIdEOyFzrtF"; // "קביעת פגישה" conversion label for "booked" (send_to = GADS_ID + "/" + GADS_LABEL)
  var gOn = false;
  function cleanUrl() { return location.origin + location.pathname; } // never send the private ?booking= token
  function gads() {
    if (gOn || !GADS_ID || consent() !== "yes" || LOCAL) return;
    gOn = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GADS_ID, { page_location: cleanUrl() });
    var sc = document.createElement("script"); sc.async = true; sc.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GADS_ID);
    document.head.appendChild(sc);
  }
  // A real booking just finished on this page: count it (URL rule "/book/?booking=" + optional labelled event).
  window.addEventListener("castel:booked", function () {
    if (!gOn) return;
    window.gtag("config", GADS_ID, { page_location: cleanUrl() + "?booking=1" });
    if (GADS_LABEL) window.gtag("event", "conversion", { send_to: GADS_ID + "/" + GADS_LABEL });
  });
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
        "#ck-bar p{margin:0 0 12px}#ck-bar a{color:#e7eaee}#ck-bar .ck-row{display:flex;gap:8px;flex-wrap:wrap}" +
        "#ck-bar button{flex:1 1 140px;min-height:44px;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit}" +
        "#ck-bar button.ck-yes{background:linear-gradient(180deg,#fbfcfd,#dde1e6 38%,#b4bac3 52%,#f1f3f5);color:#0b0b0b;border-color:transparent}" +
        "@media(max-width:860px){body:has(.ti-dock) #ck-bar{bottom:calc(104px + env(safe-area-inset-bottom))}}html[data-theme=light] #ck-bar{background:rgba(250,248,244,.95);color:#1a1a1a;border-color:rgba(0,0,0,.1)}html[data-theme=light] #ck-bar button{border-color:rgba(0,0,0,.18)}";
      document.head.appendChild(st);
    }
    var en = EN(), pre = /\/(book|my|style|duo|gift|model|academy|privacy|accessibility)\//.test(location.pathname) ? "../" : "";
    var d = document.createElement("div"); d.id = "ck-bar"; d.setAttribute("role", "dialog"); d.setAttribute("aria-live", "polite");
    d.setAttribute("aria-label", en ? "Cookies" : "עוגיות");
    d.innerHTML = "<p>" + (en
      ? "🍪 We use our own cookie to see how many people visit and where they get stuck when booking — so we can improve." + (GADS_ID ? " With your OK we also use Google's measurement to know if our ads bring bookings." : " No ads, no outside companies.") + " <a href=\"" + pre + "privacy/\">Privacy</a>"
      : "🍪 אנחנו משתמשים בעוגייה שלנו כדי לראות כמה אנשים נכנסים ואיפה נתקעים בקביעת תור — כדי לשפר." + (GADS_ID ? " באישור שלך נשתמש גם במדידה של Google כדי לדעת אם המודעות שלנו מביאות תורים." : " בלי פרסומות ובלי חברות חיצוניות.") + " <a href=\"" + pre + "privacy/\">פרטיות</a>") +
      "</p><div class=\"ck-row\"><button type=\"button\" class=\"ck-yes\">" + (en ? "Accept" : "מאשר/ת") + "</button><button type=\"button\" class=\"ck-no\">" + (en ? "Essential only" : "רק הכרחי") + "</button></div>";
    d.querySelector(".ck-yes").onclick = function () { setC("castel_consent", "yes", 365); d.remove(); sent = {}; ev("page_view", true); gads(); };
    d.querySelector(".ck-no").onclick = function () { setC("castel_consent", "no", 365); setC("castel_vid", "", -1); d.remove(); };
    document.body.appendChild(d);
  }
  window.CastelCookies = { open: function () { var b = document.getElementById("ck-bar"); if (b) b.remove(); banner(); }, state: consent };
  var showBanner = function () { if (!consent()) setTimeout(banner, 1200); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showBanner); else showBanner();
  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-cookie-settings]"); if (t) { e.preventDefault(); window.CastelCookies.open(); } });
  gads();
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
