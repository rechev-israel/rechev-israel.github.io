/* il.cutzz · floating chat assistant.
   Rule based, not a language model: every price, free time and opening hour is read live from the booking system.
   What it doesn't know it says so, and offers WhatsApp with the visitor's question already written. It never books by itself. */
(function () {
  "use strict";
  if (window.top !== window || document.querySelector(".ct-fab")) return;
  var BASE = "https://castel-studio-delta.vercel.app/api/public", WA = "https://wa.me/972555711239?text=", KEY = "castel.chat";
  var WAZE = "https://waze.com/ul?q=%D7%99%D7%A8%D7%99%D7%97%D7%95%2012%20%D7%90%D7%A9%D7%A7%D7%9C%D7%95%D7%9F&navigate=yes";
  var he = function () { return document.documentElement.lang !== "en"; }, L = function (h, e) { return he() ? h : e; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var C = null, ST = null, loading = null, log = [], last = "", box, fab, busy = false;

  var css = '.ct-fab{position:fixed;z-index:43;bottom:calc(92px + env(safe-area-inset-bottom));left:24px;width:56px;height:56px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.42);background:radial-gradient(circle at 34% 24%,#34383e,#0b0c0e 72%);box-shadow:0 14px 34px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.32);display:grid;place-items:center;cursor:pointer;transition:transform .3s,opacity .25s,visibility .25s}' +
    '.ct-fab img,.ct-av img{filter:grayscale(1) brightness(1.45)}.ct-fab img{width:auto;height:25px}.ct-fab:hover{transform:translateY(-3px)}.ct-fab i{position:absolute;top:3px;right:3px;width:10px;height:10px;border-radius:50%;background:#eef1f5;box-shadow:0 0 9px #dfe6ef;border:2px solid #0b0c0e}' +
    '.ct-fab.off,body:has(.ct-box.show) .ct-fab,body:has(.pm-sheet) .ct-fab,body:has(#ck-bar) .ct-fab,body:has(.bp-modal) .ct-fab,body:has(.crv-wrap) .ct-fab,body:has(.inst-pop) .ct-fab{opacity:0;visibility:hidden;pointer-events:none}' +
    '.ct-box{position:fixed;z-index:2147481000;left:24px;bottom:calc(24px + env(safe-area-inset-bottom));width:min(390px,calc(100vw - 24px));height:min(600px,calc(100dvh - 48px));display:flex;flex-direction:column;overflow:hidden;border-radius:26px;border:1px solid rgba(255,255,255,.17);background:linear-gradient(180deg,rgba(26,28,32,.985),rgba(9,10,11,.99));color:#f2f4f6;box-shadow:0 34px 80px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,255,255,.2);opacity:0;visibility:hidden;transform:translateY(18px) scale(.98);transform-origin:0 100%;transition:opacity .25s,transform .35s cubic-bezier(.2,.8,.2,1),visibility .25s;font-family:Heebo,Arial,sans-serif;font-size:15.5px;line-height:1.5}' +
    '.ct-box.show{opacity:1;visibility:visible;transform:none}.ct-hd{display:flex;align-items:center;gap:11px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.1)}.ct-av{flex:0 0 42px;height:42px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(255,255,255,.34);background:#0b0c0e}.ct-av img{height:20px;width:auto}' +
    '.ct-tt{flex:1;min-width:0}.ct-tt b{display:block;font-weight:500;font-size:16.5px;line-height:1.25}.ct-tt span{display:block;color:#a7adb5;font-size:12.5px}.ct-hd button{flex:0 0 44px;height:44px;border:0;border-radius:50%;background:transparent;color:#dfe3e8;font-size:19px;cursor:pointer}.ct-hd button:hover{background:rgba(255,255,255,.08)}' +
    '.ct-log{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:16px;display:flex;flex-direction:column;gap:10px}.ct-m{max-width:88%;padding:11px 15px;border-radius:18px;overflow-wrap:anywhere}:is(.ct-m,.hp-msg) p{margin:0}:is(.ct-m,.hp-msg) p+p,:is(.ct-m,.hp-msg) p+div,:is(.ct-m,.hp-msg) ul+p,:is(.ct-m,.hp-msg) ul+div{margin-top:9px}:is(.ct-m,.hp-msg) ul{margin:7px 0 0;padding:0;list-style:none}:is(.ct-m,.hp-msg) li{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-top:1px solid rgba(255,255,255,.08)}:is(.ct-m,.hp-msg) li span{color:#c5cad1}:is(.ct-m,.hp-msg) li b{font-weight:500;white-space:nowrap}' +
    '.ct-m.bot{align-self:flex-start;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-start-start-radius:6px}.ct-m.me{align-self:flex-end;background:linear-gradient(180deg,#fff,#cdd2d8);color:#0b0c0e;border-end-end-radius:6px}' +
    '.ct-ln{display:flex;flex-wrap:wrap;gap:8px}.ct-ln a{display:inline-flex;align-items:center;min-height:44px;padding:0 15px;border-radius:99px;border:1px solid rgba(255,255,255,.26);color:#fff;text-decoration:none;font-size:14.5px}.ct-ln a:first-child{background:linear-gradient(180deg,#fff,#c3c9d0);color:#0b0c0e;border-color:transparent}.ct-ln.sl a{background:none;color:#fff;border-color:rgba(255,255,255,.26)}.ct-ln a:hover{border-color:#fff}' +
    '.ct-ch{display:flex;gap:8px;overflow-x:auto;padding:10px 16px;border-top:1px solid rgba(255,255,255,.1);scrollbar-width:none}.ct-ch::-webkit-scrollbar{display:none}.ct-ch button{flex:0 0 auto;min-height:44px;padding:0 15px;border-radius:99px;border:1px solid rgba(255,255,255,.22);background:transparent;color:#eef0f3;font:inherit;font-size:14.5px;cursor:pointer}.ct-ch button:hover{border-color:#fff}' +
    '.ct-fm{display:flex;gap:9px;padding:10px 16px calc(14px + env(safe-area-inset-bottom)*.4)}.ct-fm input{flex:1;min-width:0;height:50px;padding:0 15px;border-radius:16px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.4);color:#fff;font:inherit;font-size:16px}.ct-fm input::placeholder{color:#8f959d}.ct-fm button{flex:0 0 auto;height:50px;padding:0 19px;border:0;border-radius:16px;background:linear-gradient(180deg,#fff,#c3c9d0);color:#0b0c0e;font:inherit;font-weight:500;cursor:pointer}' +
    '.ct-box :focus-visible,.ct-fab:focus-visible{outline:2px solid #fff;outline-offset:2px}.ct-dots i{display:inline-block;width:6px;height:6px;margin-inline-end:5px;border-radius:50%;background:#cfd5dc;animation:ctd 1s infinite alternate}.ct-dots i:nth-child(2){animation-delay:.2s}.ct-dots i:nth-child(3){animation-delay:.4s}@keyframes ctd{to{opacity:.2}}' +
    '@media(max-width:1080px){.ct-fab{left:14px;bottom:calc(20px + env(safe-area-inset-bottom));width:52px;height:52px}body:has(.ti-dock) .ct-fab{bottom:calc(96px + env(safe-area-inset-bottom))}body:has(.sticky-cta.show):not(:has(.ti-dock)) .ct-fab{bottom:calc(80px + env(safe-area-inset-bottom))}}' +
    '@media(max-width:560px){.ct-box{left:8px;right:8px;width:auto;bottom:calc(8px + env(safe-area-inset-bottom));height:min(620px,calc(100dvh - 24px))}}@media(prefers-reduced-motion:reduce){.ct-box,.ct-fab{transition:none}.ct-dots i{animation:none}}@media print{.ct-fab,.ct-box{display:none}}';

  function ln(items, slots) { return '<div class="ct-ln' + (slots ? " sl" : "") + '">' + items.map(function (x) { return '<a href="' + esc(x[1]) + '"' + (/^https/.test(x[1]) ? ' target="_blank" rel="noopener"' : "") + ">" + esc(x[0]) + "</a>"; }).join("") + "</div>"; }
  var P = function (t) { return "<p>" + esc(t) + "</p>"; };
  var bookL = function (s) { return [L("קביעת תור", "Book now"), "/book/" + (s ? "?service=" + encodeURIComponent(s.id) : "")]; };
  var waL = function (q) { return [L("לשאול בוואטסאפ", "Ask on WhatsApp"), WA + encodeURIComponent(q || L("היי, יש לי שאלה", "Hi, I have a question"))]; };
  var nm = function (s) { return L(s.he, s.en || s.he); }, money = function (n) { return "₪" + Number(n).toLocaleString("he-IL"); }, mins = function (n) { return n + L(" דקות", " min"); };
  function load() {
    if (C && ST) return Promise.resolve();
    if (loading) return loading;
    var g = function (u) { return fetch(BASE + u, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    loading = Promise.all([g("/booking/config"), g("/booking/status")]).then(function (r) { if (r[0] && Array.isArray(r[0].services)) C = r[0]; ST = r[1] && r[1].business !== undefined ? r[1] : null; loading = null; });
    return loading;
  }
  function day(iso) {
    var k = function (o) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() + o * 864e5)); };
    if (iso === k(0)) return L("היום", "Today"); if (iso === k(1)) return L("מחר", "Tomorrow");
    return new Intl.DateTimeFormat(L("he-IL", "en-GB"), { timeZone: "UTC", weekday: "long", day: "numeric", month: "numeric" }).format(new Date(iso + "T12:00:00Z"));
  }
  // Which service is the question about? "haircut + beard" only when both are mentioned.
  function service(q) {
    var list = (C && C.services) || [], f = function (re) { return list.filter(function (s) { return re.test(s.he + " " + s.en); })[0]; };
    var beard = /זקן|beard/.test(q), hair = /תספור|תיספור|להסתפר|שיער|haircut|\bcut\b/.test(q);
    if (beard && hair) return f(/תספורת.*זקן/); if (beard) return f(/^סידור זקן/) || f(/זקן/);
    if (/גזיר|מספריים|scissor/.test(q)) return f(/גזיר/); if (/פרימיום|premium|vip/.test(q)) return list.filter(function (s) { return s.premiumOnly; })[0];
    if (hair || /פייד|fade/.test(q)) return f(/תספורת גבר/); return null;
  }
  var main = function () { var l = (C && C.services || []).filter(function (s) { return !s.premiumOnly; }); return l.filter(function (s) { return /תספורת גבר/.test(s.he); })[0] || l[0]; };
  var RULES = [
    ["human", /לדבר עם (בן|מישהו|הספר|נציג)/], ["kids", /ילד|תינוק|\bkids?\b|child|toddler/], ["human", /נציג|בן ?אדם|לדבר עם|טלפון|להתקשר|וואטסאפ|ווצאפ|phone|call you|human|whatsapp/], ["course", /קורס|אקדמי|ללמוד|לימוד|ספרות|course|academy|learn/],
    ["cancel", /ביטול|בטל|לשנות|שינוי|להזיז|לדחות|cancel|resched|change my/], ["late", /איחור|מאחר|\blate\b/], ["gift", /מתנה|שובר|גיפט|gift|voucher/], ["park", /חני|לחנות|parking/],
    ["where", /איפה|כתובת|הגעה|להגיע|מיקום|וויז|ווייז|waze|where|address|direction|location/], ["free", /פנוי|פנויה|תור.*(קרוב|היום|מחר|השבוע)|(קרוב|היום|מחר).*תור|free|avail|slot|next app/], ["hours", /שעות|פתוח|סגור|פותחים|סוגרים|שישי|שבת|\bopen|hours|clos/],
    ["price", /מחיר|עולה|עולים|כמה זה|עלות|₪|שקל|price|cost|how much/], ["dur", /כמה זמן|לוקח|לוקחת|אורך|how long|duration/], ["pay", /תשלום|לשלם|אשראי|ביט|מזומן|\bpay|credit|cash/],
    ["club", /מועדון|הטבות|נקודות|אזור אישי|התור שלי|התורים שלי|club|points|rewards|my app/], ["book", /לקבוע|לקבוע|קובעים|להזמין|תור|book|appoint/], ["how", /מה (אומר|נשמע|קורה|המצב|שלומ|העניינים|איתך)|איך (אתה|הולך)|how are you|what'?s up/], ["who", /איך קוראים|מה השם|your name|מי אתה|מי זה|אתה (רובוט|בוט|אמיתי|אנושי)|רובוט|\bbot\b|who are you|are you (real|human)/], ["hi", /^(היי|הי|שלום|אהלן|בוקר טוב|ערב טוב|hi|hey|hello)\b|^(היי|הי|שלום|אהלן)/], ["thx", /תודה|מעולה|אחלה|thank|great/], ["who", /להב|lahav/]
  ];
  function intent(q) { for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(q)) return RULES[i][0]; return service(q) ? "price" : ""; }
  function price(s) { return P(nm(s) + ": " + money(s.price) + L(", בערך ", ", about ") + mins(s.durationMin) + "."); }
  function reply(q) {
    var t = q.toLowerCase(), k = intent(t), s = service(t), phone = (C && C.phone) || "", h = C ? Math.round((C.cancelNoticeMin || 0) / 60) : 0;
    var off = P(L("לא הצלחתי להביא את הנתונים כרגע.", "I couldn't load the live data right now.")) + ln([waL(q), bookL()]);
    if (k === "hi") return P(L("היי! במה אפשר לעזור?", "Hi! How can I help?"));
    if (k === "how") return P(L("הכול טוב, תודה ששאלת! במה אפשר לעזור? אולי לבדוק תור פנוי?", "All good, thanks for asking! How can I help? Maybe find you a free time?")) + ln([bookL()]);
    if (k === "who") return P(L("אני להב, עוזר דיגיטלי, לא בן אדם. אני עונה על מחירים, שעות, כתובת ותורים. כדי לדבר עם הצוות אפשר לכתוב בוואטסאפ.", "I'm Lahav, a digital assistant, not a person. I answer about prices, hours, the address and appointments. To reach the team, use WhatsApp.")) + ln([waL()]);
    if (k === "thx") return P(L("בשמחה. נתראה במספרה!", "You're welcome. See you at the shop!"));
    if (k === "kids") return P(L("אנחנו מספרת גברים, ולא עושים תספורות ילדים.", "We're a men's barbershop and don't do children's haircuts."));
    if (k === "human") return P(L("אפשר לכתוב לנו בוואטסאפ" + (phone ? " או להתקשר ל־" + phone : "") + ".", "Message us on WhatsApp" + (phone ? " or call " + phone : "") + ".")) + ln([waL()].concat(phone ? [[L("להתקשר", "Call"), "tel:" + phone]] : []));
    if (k === "course") return P(L("קורס ספרות למתחילים: 6 מפגשים, 13 שעות. מסלול קבוצתי ₪5,500, מסלול פרטי ₪6,500.", "Barbering course for beginners: 6 sessions, 13 hours. Group ₪5,500, private ₪6,500.")) + ln([[L("לפרטים והרשמה", "Details & sign-up"), "/academy/"]]);
    if (k === "gift") return P(L("אפשר לשלוח כרטיס מתנה מהאתר.", "You can send a gift card from the website.")) + ln([[L("לכרטיס מתנה", "Gift card"), "/gift/"]]);
    if (k === "where") return P(L("אנחנו ביריחו 12/2, אשקלון.", "We're at Jericho Street 12/2, Ashkelon.")) + ln([[L("ניווט ב־Waze", "Navigate with Waze"), WAZE]]);
    if (k === "park") { var pk = ST && ST.arrival && ST.arrival.parking && L(ST.arrival.parking.he, ST.arrival.parking.en || ST.arrival.parking.he); return pk ? P(pk) + ln([[L("ניווט ב־Waze", "Navigate with Waze"), WAZE]]) : P(L("אין לי מידע על חניה. הכי טוב לשאול אותנו.", "I don't have parking details. Best to ask us.")) + ln([waL(q)]); }
    if (k === "club") return P(L("באזור האישי רואים את התורים, המועדון וההטבות שלך.", "Your personal area shows your appointments, club and rewards.")) + ln([[L("לאזור האישי", "My area"), "/my/"]]);
    if (k === "pay") return P(L("אין לי מידע על אמצעי התשלום. הכי טוב לשאול אותנו.", "I don't have payment details. Best to ask us.")) + ln([waL(q)]);
    if (!C && k) return off;
    if (k === "cancel") return P(L("אפשר לבטל או לשנות באזור האישי, עד " + h + " שעות לפני התור." + (phone ? " אחרי זה, רק בטלפון " + phone + "." : ""), "Cancel or change in your personal area, up to " + h + " hours before." + (phone ? " After that, call " + phone + "." : ""))) + ln([[L("לתורים שלי", "My appointments"), "/my/"]]);
    if (k === "late") { var n = C.note && L(C.note.he, C.note.en || C.note.he); return (n ? P(n) : P(L("אם מאחרים, הכי טוב להודיע לנו.", "If you're running late, please let us know."))) + ln([[L("לעדכן בוואטסאפ", "Tell us on WhatsApp"), waL(L("היי, אני מאחר/ת לתור", "Hi, I'm running late"))[1]]]); }
    if (k === "hours") return hours() || off;
    if (k === "free") return C.open ? free(s || main(), q) : P(L("קביעת התורים באתר סגורה כרגע.", "Online booking is closed right now.")) + ln([waL(q)]);
    if (k === "price" && (!s || /תספורת גבר/.test(s.he) && !/גבר|רגיל|\bmen/.test(t))) return P(L("המחירים שלנו:", "Our prices:")) + "<ul>" + C.services.map(function (x) { return "<li><span>" + esc(nm(x)) + "</span><b>" + money(x.price) + " · " + mins(x.durationMin) + "</b></li>"; }).join("") + "</ul>" + ln([bookL()]);
    if (k === "price" || (k === "dur" && s)) return price(s) + ln([bookL(s)]);
    if (k === "dur") return "<ul>" + C.services.map(function (x) { return "<li><span>" + esc(nm(x)) + "</span><b>" + mins(x.durationMin) + "</b></li>"; }).join("") + "</ul>";
    if (k === "book") return P(L("בוחרים שירות, יום ושעה, ומקבלים אישור.", "Choose a service, a day and a time, and get a confirmation.")) + ln([bookL(s)]);
    return P(L("על זה אין לי תשובה. אפשר לשאול אותי על מחירים, שעות, כתובת ותורים, או לשלוח את השאלה אלינו בוואטסאפ.", "I don't have an answer for that. Ask me about prices, hours, address or appointments, or send us your question on WhatsApp.")) + ln([waL(q)]);
  }
  function hours() {
    var b = ST && ST.business, w = (ST && ST.hours) || [], out = "";
    if (b) out = b.status === "open" ? P(L("עכשיו פתוח, עד ", "Open now, until ") + b.until.time + ".") : b.nextOpen ? P((b.status === "vacation" ? L("אנחנו בחופשה. ", "We're on a break. ") : L("עכשיו סגור. ", "Closed now. ")) + L("פותחים: ", "Opens: ") + day(b.nextOpen.date) + " " + b.nextOpen.time + ".") : "";
    if (w.some(function (d) { return d.windows.length; })) {
      var D = he() ? ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"] : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      out += "<ul>" + w.map(function (d) { return "<li><span>" + D[d.day] + '</span><b dir="ltr">' + (d.windows.map(esc).join(", ") || L("סגור", "Closed")) + "</b></li>"; }).join("") + "</ul>";
    }
    return out && out + ln([bookL()]);
  }
  function free(s, q) {
    if (!s) return P(L("לא מצאתי שירות מתאים.", "I couldn't find that service.")) + ln([bookL()]);
    return fetch(BASE + "/booking/days?serviceId=" + encodeURIComponent(s.id) + "&staffId=any&slots=1", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      var days = (d.days || []).filter(function (x) { return (x.slots || []).length; }), key = function (o) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() + o * 864e5)); };
      var want = /מחר|tomorrow/i.test(q) ? key(1) : /היום|today/i.test(q) ? key(0) : "", hit = want && days.filter(function (x) { return x.date === want; }), miss = want && !hit.length, sl = [];
      (hit && hit.length ? hit : days).some(function (x) { x.slots.some(function (y) { sl.push([day(x.date) + " " + y.label, "/book/?service=" + encodeURIComponent(s.id) + "&date=" + x.date]); return sl.length >= 5; }); return sl.length >= 5; });
      if (!sl.length) return P(L("אין כרגע תורים פנויים בימים הקרובים. אפשר להצטרף לרשימת המתנה באזור האישי.", "No free times in the coming days. You can join the waitlist in your personal area.")) + ln([[L("לאזור האישי", "My area"), "/my/"]]);
      return P((miss ? L("ביום הזה אין תור פנוי. ", "Nothing free that day. ") : "") + L("התורים הקרובים ל", "Next free times for ") + L("״" + nm(s) + "״", nm(s)) + ":") + ln(sl, true);
    }).catch(function () { return P(L("לא הצלחתי לבדוק תורים כרגע.", "I couldn't check free times right now.")) + ln([bookL(s), waL(q)]); });
  }

  // Only the visitor's questions are kept, in this tab only; answers are always worked out again from live data.
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(log.slice(-8))); } catch (e) { /* private mode */ } }
  function add(cls, html) { var d = document.createElement("div"); d.className = "ct-m " + cls; d.innerHTML = html; var g = box.querySelector(".ct-log"); g.appendChild(d); g.scrollTop = g.scrollHeight; return d; }
  // A short, natural "typing" pause (0.6 to 1 second, by answer length). Live lookups run during the pause, so nothing is slower than it must be.
  function typed(q, quick) {
    var t0 = Date.now();
    return load().then(function () { return reply(q); }).catch(function () { return P(L("משהו השתבש.", "Something went wrong.")) + ln([waL(q)]); }).then(function (html) {
      var left = quick ? 0 : 600 + Math.min(400, html.replace(/<[^>]+>/g, "").length * 3) - (Date.now() - t0);
      return left > 0 ? new Promise(function (ok) { setTimeout(function () { ok(html); }, left); }) : html;
    });
  }
  var DOTS = function () { return '<span class="ct-dots" role="img" aria-label="' + L("מקליד", "Typing") + '"><i></i><i></i><i></i></span>'; };
  window.IlChat = { answer: typed, dots: DOTS }; // the assistant at the bottom of the homepage uses the same answers
  function ask(q, quick) {
    q = String(q || "").trim().slice(0, 200); if (!q || busy) return Promise.resolve(); busy = true; log.push(q); save(); add("me", esc(q));
    var sub = box.querySelector(".ct-tt span"), txt = sub.textContent; sub.textContent = L("מקליד…", "Typing…"); var b = add("bot", DOTS());
    return typed(q, quick).then(function (html) { sub.textContent = txt; b.innerHTML = html; busy = false; var g = box.querySelector(".ct-log"); g.scrollTop = Math.max(0, b.offsetTop - 70 - g.offsetTop + g.clientTop); if (b.offsetTop + b.offsetHeight - g.offsetTop < g.clientHeight) g.scrollTop = 0; });
  }
  function hello() { add("bot", P(L("היי! אני להב, העוזר הדיגיטלי של il.cutzz. אפשר לשאול אותי על מחירים, שעות, כתובת ותורים פנויים.", "Hi! I'm Lahav, the il.cutzz digital assistant. Ask me about prices, hours, the address and free times."))); }
  function draw() {
    var chips = he() ? ["מתי התור הפנוי הקרוב?", "כמה עולה תספורת?", "מה שעות הפתיחה?", "איפה אתם?", "איך מבטלים תור?", "פרטים על הקורס"] : ["Next free time?", "How much is a haircut?", "Opening hours?", "Where are you?", "How do I cancel?", "About the course"];
    fab.setAttribute("aria-label", L("צ׳אט עם להב, העוזר הדיגיטלי", "Chat with Lahav, the digital assistant")); box.setAttribute("aria-label", L("להב, העוזר הדיגיטלי של il.cutzz", "Lahav, il.cutzz digital assistant")); box.dir = he() ? "rtl" : "ltr";
    box.innerHTML = '<div class="ct-hd"><span class="ct-av"><img src="/images/logo-mark.png" alt=""></span><div class="ct-tt"><b>' + L("להב", "Lahav") + "</b><span>" + L("העוזר הדיגיטלי של il.cutzz", "il.cutzz digital assistant") + '</span></div><button type="button" data-new aria-label="' + L("שיחה חדשה", "New chat") + '" title="' + L("שיחה חדשה", "New chat") + '">↺</button><button type="button" data-x aria-label="' + L("סגירה", "Close") + '">✕</button></div><div class="ct-log" role="log" aria-live="polite"></div><div class="ct-ch">' + chips.map(function (c) { return '<button type="button" data-q>' + esc(c) + "</button>"; }).join("") + '</div><form class="ct-fm"><input name="q" maxlength="200" autocomplete="off" enterkeyhint="send" placeholder="' + L("כתבו שאלה…", "Type a question…") + '" aria-label="' + L("השאלה שלך", "Your question") + '"><button type="submit">' + L("שליחה", "Send") + "</button></form>";
    hello();
  }
  function open() {
    last = document.activeElement; if (!box.firstChild) { draw(); var old = []; try { old = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) { /* none */ } log = []; old.slice(-3).reduce(function (p, q) { return p.then(function () { return ask(q, true); }); }, Promise.resolve()); }
    load(); box.classList.add("show"); box.inert = false; if (matchMedia("(hover: hover)").matches) box.querySelector("input").focus({ preventScroll: true }); else box.querySelector("[data-x]").focus({ preventScroll: true });
  }
  function close() { box.classList.remove("show"); box.inert = true; if (last && last.focus) last.focus({ preventScroll: true }); }

  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  fab = document.createElement("button"); fab.type = "button"; fab.className = "ct-fab"; fab.setAttribute("aria-haspopup", "dialog"); fab.setAttribute("aria-label", L("צ׳אט עם להב, העוזר הדיגיטלי", "Chat with Lahav, the digital assistant")); fab.innerHTML = '<img src="/images/logo-mark.png" alt=""><i aria-hidden="true"></i>';
  box = document.createElement("section"); box.className = "ct-box"; box.setAttribute("role", "dialog"); box.inert = true;
  document.body.appendChild(fab); document.body.appendChild(box);
  fab.addEventListener("click", open);
  var old = document.getElementById("help"); // the assistant card at the bottom of the homepage: don't cover it
  if (old && window.IntersectionObserver) new IntersectionObserver(function (e) { fab.classList.toggle("off", e[0].isIntersecting); }).observe(old);
  box.addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; if (b.hasAttribute("data-x")) close(); else if (b.hasAttribute("data-new")) { log = []; save(); box.querySelector(".ct-log").innerHTML = ""; hello(); } else if (b.hasAttribute("data-q")) ask(b.textContent); });
  box.addEventListener("submit", function (e) { e.preventDefault(); var i = e.target.elements.q; ask(i.value); i.value = ""; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && box.classList.contains("show")) close(); });
  new MutationObserver(function () { if (!box.firstChild) return; log = []; save(); draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
