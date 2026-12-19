/* =====================================================================
   MY il.cutzz · תוספות: מרכז התראות, עזרה ופנייה פרטית, הסכמה לפרסום תמונה, שיתוף הלוק שלי
   הכל דרך ה־API הקיים של MY (מפתח המכשיר). פנייה פרטית מגיעה רק לבעל המספרה.
   תמונה מתפרסמת באתר רק אם הלקוח הסכים וגם בעל המספרה בחר לפרסם אותה.
   ===================================================================== */
(function () {
  "use strict";
  var SEEN = "castel.notif.seen";
  var he = function () { return document.documentElement.lang !== "en"; };
  var M = function () { return window.CastelMY; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  var T = {
    he: {
      center: "מרכז ההתראות", none: "אין התראות חדשות. כשיהיה משהו חשוב, הוא יופיע כאן.", allRead: "סימון הכל כנקרא", unread: "{n} חדשות", upToDate: "הכל מעודכן",
      k: { reminder: "תזכורת לתור ב־{d} בשעה {t}", earlier: "התפנה תור מוקדם יותר: {d} {t}", waitlist: "התפנה מקום ברשימת ההמתנה: {d} {t}", reward: "קיבלת הטבה: {l}", surprise: "מחכה לך הפתעה 🎁", vip: "הודעה לחברי VIP", nextcut: "אולי הגיע הזמן לתספורת הבאה", birthday: "יום הולדת שמח! 🎉", consult: "המספרה ענתה לבקשת הייעוץ שלך", support: "המספרה ענתה לפנייה שלך" },
      helpH: "עזרה ותמיכה", helpSub: "שאלה, בעיה או משוב פרטי? הפנייה מגיעה ישירות למספרה ולא מתפרסמת.", faq: "שאלות נפוצות", newReq: "פנייה פרטית", myReqs: "הפניות שלי",
      st: { OPEN: "ממתין לתשובה", ANSWERED: "נענה", CLOSED: "סגור" }, answer: "תשובת המספרה", closeReq: "סגירת הפנייה",
      formH: "פנייה פרטית למספרה", topic: "נושא", topics: { question: "שאלה", problem: "בעיה", feedback: "משוב פרטי", other: "אחר" }, msg: "מה תרצה לכתוב?", linkAppt: "קשור לתור (לא חובה)", noLink: "לא קשור לתור", send: "שליחה", sent: "הפנייה נשלחה ✓ התשובה תופיע כאן",
      errMsg: "נא לכתוב לפחות כמה מילים.", errLimit: "יש לך כבר 5 פניות פתוחות. אפשר לסגור פנייה ישנה.", err: "משהו השתבש. נסו שוב.", rate: "יותר מדי פניות. נסו שוב מאוחר יותר.",
      consentH: "פרסום באתר", consentL: "אני מסכים שהתמונה הזו תוצג בקהילה של il.cutzz", consentNote: "בלי שם ובלי פרטים אישיים. המספרה מחליטה אם לפרסם, ואפשר לבטל בכל רגע. ביטול מסיר את התמונה מהאתר מיד.", published: "התמונה מפורסמת כרגע בקהילה 🌐", consentOn: "ההסכמה נשמרה ✓", consentOff: "ההסכמה בוטלה. התמונה לא תוצג באתר.",
      share: "שיתוף הלוק שלי", shareBA: "שיתוף לפני / אחרי", making: "מכין תמונה…", shareTitle: "הלוק החדש שלי", before: "לפני", after: "אחרי", dl: "התמונה נשמרה"
    },
    en: {
      center: "Notification center", none: "No new notifications. Anything important will show up here.", allRead: "Mark all as read", unread: "{n} new", upToDate: "All caught up",
      k: { reminder: "Appointment reminder: {d} at {t}", earlier: "An earlier slot opened: {d} {t}", waitlist: "A waitlist spot opened: {d} {t}", reward: "You got a reward: {l}", surprise: "A surprise is waiting 🎁", vip: "VIP message", nextcut: "Maybe it's time for your next cut", birthday: "Happy birthday! 🎉", consult: "The shop answered your consultation", support: "The shop answered your request" },
      helpH: "Help & support", helpSub: "A question, a problem or private feedback? It goes straight to the shop and is never published.", faq: "FAQ", newReq: "Private request", myReqs: "My requests",
      st: { OPEN: "Awaiting reply", ANSWERED: "Answered", CLOSED: "Closed" }, answer: "Shop's answer", closeReq: "Close request",
      formH: "Private request to the shop", topic: "Topic", topics: { question: "Question", problem: "Problem", feedback: "Private feedback", other: "Other" }, msg: "What would you like to say?", linkAppt: "Related appointment (optional)", noLink: "Not about an appointment", send: "Send", sent: "Sent ✓ The answer will appear here",
      errMsg: "Please write a few words.", errLimit: "You already have 5 open requests. Close an old one first.", err: "Something went wrong. Please try again.", rate: "Too many requests. Try again later.",
      consentH: "Show on the website", consentL: "I agree this photo may be shown in the il.cutzz community", consentNote: "No name or personal details. The shop decides whether to publish it, and you can withdraw at any time — it is removed from the site immediately.", published: "This photo is currently published 🌐", consentOn: "Consent saved ✓", consentOff: "Consent withdrawn. The photo won't be shown.",
      share: "Share my look", shareBA: "Share before / after", making: "Creating image…", shareTitle: "My new look", before: "Before", after: "After", dl: "Image saved"
    }
  };
  var L = function () { return T[he() ? "he" : "en"]; };
  var dS = function (iso) { try { return new Date(iso + "T12:00:00").toLocaleDateString(he() ? "he-IL" : "en-GB", { weekday: "short", day: "numeric", month: "numeric" }); } catch (e) { return iso; } };
  var ICONS = { reminder: "⏰", earlier: "⏩", waitlist: "✨", reward: "🎁", surprise: "🎁", vip: "👑", nextcut: "✂️", birthday: "🎂", consult: "💬", support: "🛟" };

  // ───────── notification center ─────────
  var keyOf = function (x) { return x.kind + ":" + x.id + (x.date ? ":" + x.date + x.time : "") + (x.at ? ":" + x.at : ""); };
  function seenSet() { try { return JSON.parse(read(SEEN) || "[]"); } catch (e) { return []; } }
  function unread(d) {
    var seen = seenSet(), srv = d.notifSeenAt ? Date.parse(d.notifSeenAt) : 0;
    return (d.notifications || []).filter(function (x) { return seen.indexOf(keyOf(x)) < 0 && !(x.at && srv && Date.parse(x.at) <= srv); });
  }
  function text(x) {
    var k = L().k[x.kind] || ""; return k.replace("{d}", x.date ? dS(x.date) : "").replace("{t}", x.time || "").replace("{l}", x.label || "");
  }
  function markAll(d) {
    store(SEEN, JSON.stringify((d.notifications || []).map(keyOf).slice(-80)));
    M().api("notif.seen").catch(function () { /* local state is enough */ });
  }
  function openCenter() {
    var d = M().data(); if (!d) return;
    var l = L(), list = d.notifications || [], un = unread(d).map(keyOf);
    M().sheet('<h2 class="mp-h">🔔 ' + l.center + "</h2>" + (list.length ? '<div class="mp-list">' + list.map(function (x) {
      return '<button type="button" class="mp-item' + (un.indexOf(keyOf(x)) >= 0 ? " new" : "") + '" data-mp-go="' + esc(x.kind) + '"><i aria-hidden="true">' + (ICONS[x.kind] || "•") + "</i><span>" + esc(text(x)) + "</span></button>";
    }).join("") + '</div><div class="my-row"><button type="button" class="bp-btn ghost sm" data-mp-read>' + l.allRead + "</button></div>" : '<p class="my-muted">' + l.none + "</p>"), function (box, close) {
      box.addEventListener("click", function (e) {
        if (e.target.closest("[data-mp-read]")) { markAll(d); close(); M().render(); M().toast(l.upToDate); }
        else if (e.target.closest("[data-mp-go]")) {
          var k = e.target.closest("[data-mp-go]").dataset.mpGo; markAll(d); close(); M().render();
          var target = k === "support" ? document.getElementById("mpHelp") : document.querySelector(".my-notes");
          if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });
  }

  // ───────── help & private support ─────────
  function openSupport() {
    var d = M().data(); if (!d) return;
    var l = L(), appts = (d.upcoming || []).concat((d.history || []).slice(0, 8));
    var svc = function (a) { var s = a.service; return s && typeof s === "object" ? (he() ? s.he : s.en || s.he) : s || ""; };
    M().sheet('<h2 class="mp-h">' + l.formH + '</h2><p class="my-muted bp-small">' + l.helpSub + '</p><form class="my-form" novalidate>' +
      '<label class="bp-field">' + l.topic + '<select name="topic">' + Object.keys(l.topics).map(function (k) { return '<option value="' + k + '">' + l.topics[k] + "</option>"; }).join("") + "</select></label>" +
      '<label class="bp-field">' + l.msg + '<textarea name="message" rows="4" maxlength="1500" required></textarea></label>' +
      (appts.length ? '<label class="bp-field">' + l.linkAppt + '<select name="appointmentId"><option value="">' + l.noLink + "</option>" + appts.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(dS(a.date) + " · " + a.time + " · " + svc(a)) + "</option>"; }).join("") + "</select></label>" : "") +
      '<p class="bp-err" role="alert" hidden></p><button class="bp-btn" type="submit">' + l.send + "</button></form>", function (box, close) {
      var f = box.querySelector("form"), er = box.querySelector(".bp-err");
      f.addEventListener("submit", function (e) {
        e.preventDefault(); er.hidden = true;
        if (f.message.value.trim().length < 3) { er.textContent = l.errMsg; er.hidden = false; return; }
        var b = f.querySelector("[type=submit]"); b.disabled = true;
        M().api("support.create", { topic: f.topic.value, message: f.message.value, appointmentId: f.appointmentId ? f.appointmentId.value || null : null })
          .then(function () { close(); M().toast(l.sent); M().load(); })
          .catch(function (x) { b.disabled = false; er.textContent = x.message === "limit" ? l.errLimit : x.message === "message" ? l.errMsg : x.status === 429 ? l.rate : l.err; er.hidden = false; });
      });
    });
  }

  // ───────── share my look (1080×1920 story image, made on the device) ─────────
  function img(url) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = url; }); }
  function cover(ctx, im, x, y, w, h, r) {
    var k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * k, ih = im.naturalHeight * k;
    ctx.save(); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); ctx.restore();
    ctx.save(); ctx.strokeStyle = "rgba(242,244,247,.35)"; ctx.lineWidth = 3; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.stroke(); ctx.restore();
  }
  function shareLook(id) {
    var d = M().data(); if (!d) return;
    var l = L(), x = (d.photos || []).filter(function (p) { return p.id === id; })[0]; if (!x) return;
    var pairOf = (x.kind === "before" || x.kind === "after") && x.appointmentId ? (d.photos || []).filter(function (p) { return p.id !== x.id && p.appointmentId === x.appointmentId && (p.kind === "before" || p.kind === "after") && p.kind !== x.kind; })[0] : null;
    M().toast(l.making);
    var ids = pairOf ? (x.kind === "before" ? [x.id, pairOf.id] : [pairOf.id, x.id]) : [x.id];
    Promise.all(ids.map(function (i) { return M().photoUrl(i).then(img); })).then(function (ims) {
      var c = document.createElement("canvas"); c.width = 1080; c.height = 1920; var g = c.getContext("2d");
      var bg = g.createLinearGradient(0, 0, 1080, 1920); bg.addColorStop(0, "#0b0c0e"); bg.addColorStop(0.5, "#050506"); bg.addColorStop(1, "#121418"); g.fillStyle = bg; g.fillRect(0, 0, 1080, 1920);
      var chrome = g.createLinearGradient(0, 0, 1080, 0); chrome.addColorStop(0, "#9aa0a8"); chrome.addColorStop(0.5, "#f2f4f7"); chrome.addColorStop(1, "#aeb4bc");
      g.textAlign = "center"; g.fillStyle = chrome; g.font = "300 92px 'Cormorant Garamond', Georgia, serif"; g.fillText("il.cutzz", 540, 190);
      g.font = "500 26px Manrope, Arial, sans-serif"; g.fillStyle = "rgba(242,244,247,.6)"; g.fillText(he() ? "ASHKELON · BARBER STUDIO" : "ASHKELON · BARBER STUDIO", 540, 240);
      if (ims.length === 2) {
        cover(g, ims[0], 70, 330, 455, 1100, 36); cover(g, ims[1], 555, 330, 455, 1100, 36);
        g.font = "500 34px Heebo, Arial, sans-serif"; g.fillStyle = "#f2f4f7"; g.fillText(l.before, 297, 1500); g.fillText(l.after, 782, 1500);
      } else cover(g, ims[0], 90, 330, 900, 1200, 40);
      g.font = "300 58px Heebo, 'Cormorant Garamond', serif"; g.fillStyle = chrome; g.fillText(x.styleName || l.shareTitle, 540, ims.length === 2 ? 1620 : 1640);
      g.font = "400 30px Manrope, Arial, sans-serif"; g.fillStyle = "rgba(242,244,247,.7)"; g.fillText("@castel.cutzz", 540, 1800);
      c.toBlob(function (blob) {
        var file = new File([blob], "il-cutzz-look.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file], title: l.shareTitle }).catch(function () { /* cancelled */ });
        else { var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "il-cutzz-look.png"; document.body.appendChild(a); a.click(); a.remove(); M().toast(l.dl); }
      }, "image/png");
    }).catch(function () { M().toast(l.err); });
  }

  // ───────── hooks used by my.js ─────────
  window.MYPLUS = {
    homeTop: function (d) {
      var n = unread(d).length, l = L();
      return '<button type="button" class="mp-bell" data-mp-center aria-label="' + l.center + '"><span class="mp-bell-ic" aria-hidden="true">🔔' + (n ? '<b>' + n + "</b>" : "") + "</span><span>" + l.center + '</span><small>' + (n ? l.unread.replace("{n}", n) : l.upToDate) + "</small></button>";
    },
    supportNote: function (x) { return '<div class="my-note hot"><i aria-hidden="true">🛟</i><span>' + L().k.support + '</span><button type="button" class="bp-link" data-mp-help>' + L().answer + "</button></div>"; },
    homeHelp: function (d) {
      var l = L(), list = d.support || [];
      return '<section class="my-sec" id="mpHelp"><h2>' + l.helpH + '</h2><div class="my-card"><p class="my-muted">' + l.helpSub + '</p><div class="my-row"><button type="button" class="bp-btn sm" data-mp-support>' + l.newReq + '</button><a class="bp-btn ghost sm" href="/#help">' + l.faq + "</a></div>" +
        (list.length ? '<h3 class="mp-sub">' + l.myReqs + "</h3>" + list.map(function (r) {
          return '<div class="mp-req"><p><b>' + esc(l.topics[r.topic] || r.topic) + '</b> <span class="mp-st ' + r.status.toLowerCase() + '">' + (l.st[r.status] || r.status) + '</span> <small class="my-muted">' + esc(r.createdAt) + '</small></p><p class="mp-msg">' + esc(r.message) + "</p>" +
            (r.answer ? '<div class="mp-ans"><small>' + l.answer + "</small><p>" + esc(r.answer) + "</p></div>" : "") +
            (r.status !== "CLOSED" ? '<button type="button" class="bp-link" data-mp-close="' + esc(r.id) + '">' + l.closeReq + "</button>" : "") + "</div>";
        }).join("") : "") + "</div></section>";
    },
    photoExtra: function (x) {
      var l = L(), ba = x.kind === "before" || x.kind === "after";
      return '<div class="mp-consent"><p class="mp-sub">' + l.consentH + '</p><label class="my-toggle">' + l.consentL + '<input type="checkbox" data-mp-consent="' + esc(x.id) + '"' + (x.publicConsent ? " checked" : "") + '></label><p class="my-muted bp-small">' + l.consentNote + "</p>" + (x.published ? '<p class="bp-small">' + l.published + "</p>" : "") + "</div>" +
        '<div class="my-row"><button type="button" class="bp-btn ghost sm" data-mp-share="' + esc(x.id) + '">↗ ' + (ba ? l.shareBA : l.share) + "</button></div>";
    }
  };

  document.addEventListener("click", function (e) {
    if (!M()) return;
    var t = e.target.closest && e.target;
    if (!t) return;
    if (t.closest("[data-mp-center]")) openCenter();
    else if (t.closest("[data-mp-support]")) openSupport();
    else if (t.closest("[data-mp-help]")) { var h = document.getElementById("mpHelp"); if (h) h.scrollIntoView({ behavior: "smooth" }); }
    else if (t.closest("[data-mp-share]")) shareLook(t.closest("[data-mp-share]").dataset.mpShare);
    else if (t.closest("[data-mp-close]")) {
      M().api("support.close", { id: t.closest("[data-mp-close]").dataset.mpClose }).then(function () { M().load(); }).catch(function () { M().toast(L().err); });
    }
  });
  document.addEventListener("change", function (e) {
    var c = e.target.closest && e.target.closest("[data-mp-consent]"); if (!c || !M()) return;
    var on = c.checked;
    M().api("photo.consent", { id: c.dataset.mpConsent, consent: on }).then(function () {
      var x = (M().data().photos || []).filter(function (p) { return p.id === c.dataset.mpConsent; })[0]; if (x) { x.publicConsent = on; if (!on) x.published = false; }
      M().toast(on ? L().consentOn : L().consentOff);
    }).catch(function () { c.checked = !on; M().toast(L().err); });
  });

  var css = document.createElement("style");
  css.textContent =
    ".mp-bell{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:12px;width:100%;margin:18px 0 4px;padding:14px 16px;border-radius:var(--r,18px);border:1px solid var(--glass-brd,rgba(255,255,255,.12));background:var(--glass,rgba(255,255,255,.04));color:inherit;font:inherit;text-align:start;cursor:pointer;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}" +
    ".mp-bell small{opacity:.65;font-size:12px}.mp-bell-ic{position:relative;font-size:20px}.mp-bell-ic b{position:absolute;top:-6px;inset-inline-end:-10px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--gold2,#f2f4f7);color:#050506;font:600 11px/18px Manrope,sans-serif;text-align:center}" +
    ".mp-h{margin:0 0 12px;font-weight:300;font-size:24px}.mp-sub{margin:16px 0 6px;font-size:13px;letter-spacing:.06em;opacity:.8}" +
    ".mp-list{display:grid;gap:8px}.mp-item{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:14px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);color:inherit;font:inherit;text-align:start;cursor:pointer}" +
    ".mp-item.new{border-color:rgba(var(--gold2-rgb,242,244,247),.45);background:rgba(var(--gold2-rgb,242,244,247),.07)}.mp-item.new span::after{content:' •';color:var(--gold2,#f2f4f7)}" +
    ".mp-req{padding:12px 0;border-top:1px solid rgba(255,255,255,.08)}.mp-req p{margin:0 0 6px}.mp-msg{white-space:pre-wrap;opacity:.85}.mp-ans{margin:8px 0;padding:10px 12px;border-radius:12px;background:rgba(var(--gold2-rgb,242,244,247),.07);border:1px solid rgba(var(--gold2-rgb,242,244,247),.2)}.mp-ans p{white-space:pre-wrap;margin:4px 0 0}" +
    ".mp-st{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.18)}.mp-st.answered{border-color:rgba(var(--gold2-rgb,242,244,247),.6)}.mp-st.closed{opacity:.55}" +
    ".mp-consent{margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,.08)}";
  document.head.appendChild(css);
})();
