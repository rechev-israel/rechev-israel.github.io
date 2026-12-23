/* =====================================================================
   MY il.cutzz · האזור האישי של לקוחות il.cutzz
   כל הנתונים מגיעים ממערכת הניהול (il.cutzz OS) דרך מפתח המכשיר הפרטי
   שנוצר כשהלקוח קבע תור מהמכשיר הזה או פתח את קישור התור שלו.
   השרת מחליט של מי הנתונים, לא הדפדפן.
   ===================================================================== */
(function () {
  "use strict";
  // Clear yes/no window for cancelling. The phone's own confirm() shows "ביטול / אישור", and customers who want
  // to cancel naturally tap "ביטול" — which closes the question and cancels nothing.
  function askYesNo(q, yes, no) {
    var en = document.documentElement.lang === "en";
    yes = yes || (en ? "Yes, cancel the booking" : "כן, לבטל את התור"); no = no || (en ? "No, keep it" : "לא, להשאיר את התור");
    return new Promise(function (res) {
      var d = document.createElement("div"), prev = document.activeElement;
      d.setAttribute("role", "alertdialog"); d.setAttribute("aria-modal", "true");
      d.style.cssText = "position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:16px;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)";
      d.innerHTML = '<div style="width:100%;max-width:380px;padding:24px 20px 20px;border-radius:22px;border:1px solid rgba(255,255,255,.14);background:#141416;color:#f3efe8;text-align:center;box-shadow:0 30px 60px -20px rgba(0,0,0,.8)">' +
        '<p data-q style="margin:0 0 18px;font-size:17px;font-weight:600;line-height:1.5"></p><div style="display:flex;flex-direction:column;gap:10px">' +
        '<button type="button" data-yes style="min-height:50px;border-radius:999px;border:0;font:inherit;font-size:16px;font-weight:700;cursor:pointer;background:#c0392b;color:#fff"></button>' +
        '<button type="button" data-no style="min-height:50px;border-radius:999px;font:inherit;font-size:16px;font-weight:600;cursor:pointer;background:transparent;color:inherit;border:1px solid rgba(255,255,255,.25)"></button></div></div>';
      d.querySelector("[data-q]").textContent = q; d.querySelector("[data-yes]").textContent = yes; d.querySelector("[data-no]").textContent = no;
      d.setAttribute("aria-label", q);
      function done(v) { d.remove(); document.removeEventListener("keydown", key); try { prev && prev.focus && prev.focus(); } catch (e) { /* ignore */ } res(v); }
      function key(e) { if (e.key === "Escape") done(false); }
      d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-no]")) done(false); else if (e.target.closest("[data-yes]")) done(true); });
      document.addEventListener("keydown", key); document.body.appendChild(d); d.querySelector("[data-no]").focus();
    });
  }
  var BASE = "https://castel-studio-delta.vercel.app/api/public";
  var PORTAL = BASE + "/portal";
  var root = document.querySelector("[data-my-castel]"), tabsEl = document.getElementById("myTabs");
  if (!root) return;

  // il.cutzz location (official address from the owner; navigation by address — no invented coordinates)
  var ADDR = { he: "יריחו 12/2, אשקלון", en: "Jericho Street 12/2, Ashkelon, Israel" };
  var WAZE = "https://waze.com/ul?q=%D7%99%D7%A8%D7%99%D7%97%D7%95%2012%20%D7%90%D7%A9%D7%A7%D7%9C%D7%95%D7%9F&navigate=yes";
  var GMAPS = "https://www.google.com/maps/search/?api=1&query=Jericho+12+Ashkelon+Israel";
  function locBlock() {
    var he = document.documentElement.lang !== "en";
    return '<div class="loc-box"><p class="loc-t">📍 ' + (he ? ADDR.he : ADDR.en) + '</p><div class="loc-btns"><a class="loc-b" href="' + WAZE + '" target="_blank" rel="noopener">' + (he ? "ניווט ב־Waze" : "Waze") + '</a><a class="loc-b" href="' + GMAPS + '" target="_blank" rel="noopener">' + (he ? "ניווט ב־Google Maps" : "Google Maps") + '</a><button type="button" class="loc-b" data-copy-addr="' + (he ? ADDR.he : ADDR.en) + '">' + (he ? "העתקת כתובת" : "Copy address") + "</button></div></div>";
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-copy-addr]"); if (!b) return;
    var v = b.getAttribute("data-copy-addr"), o = b.textContent, ok = function () { b.textContent = document.documentElement.lang === "en" ? "Copied ✓" : "הועתק ✓"; setTimeout(function () { b.textContent = o; }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(ok).catch(function () { prompt("", v); }); else prompt("", v);
  });
  var DEV = "castel.booking.device", ME = "castel.booking.me";
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function device() { var d = read(DEV); return d && /^[A-Za-z0-9_-]{30,64}$/.test(d) ? d : ""; }
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var lang = function () { return document.documentElement.lang === "en" ? "en" : "he"; };
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var T = {
    he: {
      title: "MY il.cutzz · האזור האישי", backSite: "חזרה לאתר", loading: "טוען…", err: "משהו השתבש. נסו שוב.", saved: "נשמר ✓", close: "סגירה", cancel: "ביטול",
      tabs: ["בית", "תורים", "המועדון", "התספורת", "הגלריה"],
      hello: "שלום, <em>{n}</em>", member: "חבר/ה ב־il.cutzz מאז {d}", visits: "{n} ביקורים",
      next: "התור הבא שלך", noNext: "אין תור קרוב", noNextSub: "מתי נתראה שוב?", book: "קביעת תור", again: "קביעת תור חוזר", againSub: "אותו שירות, בלי לבחור שוב",
      cal: "ליומן", waze: "Waze", maps: "מפות", cancelAppt: "ביטול התור", cancelQ: "לבטל את התור?", tooLate: "כבר מאוחר מדי לבטל אונליין. התקשרו למספרה.", call: "התקשרות",
      notes: "עדכונים", nReminder: "תזכורת: התור שלך ב־{d} בשעה {t}", nWaitlist: "התפנה תור שמתאים לרשימת ההמתנה שלך: {d} בשעה {t}", nWaitlistGo: "לקביעה", nReward: "מחכה לך הטבה: {l}", nVip: "הודעה לחברי VIP",
      quick: "פעולות מהירות", qBook: "תור חדש", qBookSub: "יום ושעה פנויים", qWait: "רשימת המתנה", qWaitSub: "נודיע כשמתפנה", qCut: "התספורת שלי", qCutSub: "שהספר יידע בדיוק", qLooks: "הגלריה שלי", qLooksSub: "תמונות פרטיות",
      upcoming: "תורים קרובים", history: "היסטוריה", noHistory: "עוד אין היסטוריית תורים.", rate: "דירוג", rated: "דירגת", st: { CONFIRMED: "מאושר", SCHEDULED: "ממתין לאישור", CANCELLED: "בוטל", COMPLETED: "הושלם", NO_SHOW: "לא הגיע" },
      wl: "רשימת המתנה", wlSub: "לא מצאת שעה שמתאימה? נודיע לך כשמתפנה. התור לא נשמר אוטומטית: מי שקובע ראשון מקבל את השעה.", wlSvc: "שירות", wlDates: "ימים מתאימים (עד 5)", wlFrom: "משעה", wlTo: "עד שעה", wlHow: "איך להודיע", wlPortal: "ב־MY il.cutzz", wlWa: "גם בוואטסאפ (כשהמספרה מחוברת)", wlJoin: "הצטרפות לרשימה", wlLeave: "יציאה מהרשימה", wlMatch: "התפנה: {d} בשעה {t}", wlActive: "ממתין", wlNone: "בחרו לפחות יום אחד.",
      club: "<span class=\"ilc\">il.cutzz</span> CLUB", clubOff: "מועדון הלקוחות עוד לא פעיל. כשיופעל, הביקורים שלך כבר ייספרו.", toReward: "עוד {n} ביקורים ל{r}", rewardReady: "הגעת להטבה! הציגו אותה במספרה.", rewards: "ההטבות שלי", noRewards: "עדיין אין הטבות.", rs: { AVAILABLE: "זמינה", REDEEMED: "מומשה", EXPIRED: "פגה", VOID: "בוטלה" }, validDays: "תוקף ההטבה: {n} ימים",
      vip: "<span class=\"ilc\">il.cutzz</span> VIP", vipSince: "חבר/ה מאז {d}", vipBenefits: "ההטבות שלך", vipNot: "חברות VIP ניתנת ללקוחות קבועים.", vipAuto: "אחרי {n} ביקורים שהושלמו מצטרפים אוטומטית ({v}/{n}).",
      friends: "חבר מביא חבר", friendsSub: "שתפו את הקוד. חבר חדש שקובע תור דרך הקישור שלכם ומשלים ביקור, מזכה אתכם ב{r}.", friendGets: "והחבר מקבל {r}.", share: "שיתוף", copy: "העתקה", copied: "הועתק", invited: "הוזמנו", qualified: "הצליחו", pendingR: "בהמתנה", shareText: "קובעים תור ב־il.cutzz עם הקישור שלי:",
      cut: "MY HAIRCUT · התספורת שלי", cutSub: "שמרו מה אתם אוהבים, והספר יראה את זה לפני התור. הפרטים והתמונה שתבחרו כאן גלויים לצוות המספרה.", style: "סגנון תספורת", fade: "סוג פייד", guards: "מספרי מכונה", top: "אורך למעלה", beard: "זקן", styling: "עיצוב / מוצר", cutNotes: "הערות אישיות", refPhoto: "תמונת רפרנס (מהגלריה שלך)", noRef: "בלי תמונה", saveCut: "שמירה", updated: "עודכן {d}",
      ph: { style: "למשל: קרופ טקסטורה", fade: "למשל: סקין פייד גבוה", guards: "למשל: 0 בצדדים, 3 למעלה", top: "למשל: 4 ס״מ", beard: "למשל: קו חד, קצר", styling: "למשל: מט, וקס", notes: "כל מה שחשוב לך" },
      looks: "MY LOOKS · הגלריה שלי", looksSub: "פרטית לגמרי. הצוות רואה רק תמונה שבחרתם לשתף או לסמן לתור הבא.", upload: "העלאת תמונה", uploading: "מעלה…", favorite: "מועדפת", shared: "משותפת עם הספר", forNext: "לתור הבא", note: "הערה", del: "מחיקת התמונה", delQ: "למחוק את התמונה לצמיתות?", useNext: "לבחור לתור הבא", tooBig: "התמונה גדולה מדי.", limit: "הגעת למספר התמונות המקסימלי.", badImg: "הקובץ אינו תמונה תקינה.",
      fb: "איך היה הביקור?", fbService: "דירוג השירות", fbText: "כמה מילים (לא חובה)", fbSuggest: "הצעה לשיפור (פרטי, רק למספרה)", fbPublic: "אפשר לפרסם את הביקורת באתר", fbSend: "שליחה", fbThanks: "תודה על המשוב! 🙏",
      loginT: "MY <span class=\"ilc\">il.cutzz</span>", loginH: "האזור האישי שלך", loginSub: "התורים, המועדון, התספורת שלך והגלריה הפרטית, במקום אחד.", loginHow: "האזור האישי נפתח אוטומטית במכשיר שממנו קבעת תור, או אחרי שפותחים את הקישור של התור שלך.", loginBook: "קביעת תור", loginPhone: "צפייה בתורים לפי מספר טלפון", phone: "מספר טלפון", show: "הצגה", notFound: "לא מצאנו תורים על המספר הזה.",
      live: { pending: "ממתין לאישור", confirmed: "התור אושר", soon: "התור מתקרב", delay: "יש עיכוב", ready: "אפשר להיכנס", completed: "התור הושלם", cancelled: "התור בוטל", no_show: "לא הגעת לתור" }, delayBy: "עיכוב של כ־{n} דקות",
      cdLeft: "נותרו עוד {s} לתספורת שלך", cdDays: "ימים", cdHours: "שעות", cdMins: "דקות", cdNow: "התור שלך מתחיל עכשיו ✂️", and: " ו־",
      otw: "🚶 אני בדרך", otwDone: "עדכנו את הספר שאתה בדרך ✓", here: "📍 הגעתי למספרה", hereDone: "עשית צ׳ק־אין ✓ הספר יודע שהגעת", tooEarly: "אפשר ללחוץ רק סמוך לתור.",
      resched: "שינוי מועד", reschedH: "שינוי מועד התור", reschedSub: "התור הנוכחי נשאר שמור עד שהמועד החדש נקבע בפועל.", reschedPick: "בחרו יום", reschedTime: "בחרו שעה", reschedNone: "אין שעות פנויות ביום הזה.", reschedOk: "המועד שונה ✓", reschedConfirm: "להעביר את התור ל־{d} ב־{t}?", reschedTaken: "השעה נתפסה הרגע. בחרו שעה אחרת.", reschedLate: "כבר מאוחר מדי לשנות את התור באתר. צרו קשר עם המספרה.",
      earlier: "⏩ תור מוקדם יותר", earlierH: "רוצה תור מוקדם יותר?", earlierSub: "בחר ימים וטווח שעות. כשיתפנה מועד מתאים נודיע לך כאן, והתור הנוכחי שלך נשאר שמור עד שתאשר את ההחלפה.", earlierDays: "באילו ימים", earlierFrom: "משעה", earlierTo: "עד שעה", earlierSend: "נודיע לי", earlierOn: "ביקשת תור מוקדם יותר. נודיע לך כשיתפנה.", earlierNone: "אין ימים מוקדמים יותר בחלון ההזמנות.",
      nEarlier: "התפנה מועד מוקדם יותר: {d} ב־{t}", nEarlierGo: "להעביר את התור לשם", nEarlierQ: "להעביר את התור שלך ל־{d} ב־{t}? המועד הנוכחי ישתחרר.",
      transfer: "↪ העברה למישהו אחר", transferH: "העברת התור למישהו אחר", transferSub: "המספרה צריכה לאשר את ההעברה. עד אז התור נשאר שלך בדיוק כמו שהוא.", transferName: "שם מלא של מי שיגיע", transferPhone: "הטלפון שלו/ה", transferSend: "שליחת בקשה", transferPending: "בקשת העברה ל־{n} ממתינה לאישור המספרה.", transferRejected: "בקשת ההעברה לא אושרה. התור נשאר שלך.", transferCancel: "ביטול הבקשה", transferSent: "הבקשה נשלחה ✓",
      favH: "המועדפים שלי", favSub: "נשתמש בזה כדי להציע לך תורים מתאימים. אפשר לשנות בכל רגע.", favService: "שירות מועדף", favStaff: "ספר מועדף", favDays: "ימים מועדפים", favFrom: "שעות מועדפות: מ־", favTo: "עד", favSave: "שמירת מועדפים", anyOpt: "ללא העדפה",
      eTransfer: { same_phone: "זה המספר שלך. צריך מספר של אדם אחר.", pending: "כבר יש בקשת העברה ממתינה.", name: "נא למלא שם מלא.", phone: "מספר טלפון לא תקין.", not_active: "אי אפשר להעביר את התור הזה." },
      sugH: "מומלץ בשבילך", sugBody: "לפי הביקורים שלך: {s}, {d} ב־{t}", sugGo: "לבחירת שעה ואישור", sugYes: "קביעת התור הזה", sugWith: " אצל {b}", sugNote: "שעה פנויה אמיתית לפי היומן. התור נקבע רק אחרי שתאשר.",
      apCard: "כרטיס התור", apRef: "מספר הזמנה", apApple: "Apple / iPhone", apGoogle: "Google Calendar", apShare: "שתף את התור", apDownload: "הורדת הכרטיס", apShareText: "נתראה ב־il.cutzz ✂️ {s} · {d} בשעה {t}",
      rq: "בקשות מיוחדות", rqSub: "ספרו לספר מה אתם רוצים לפני התור. הבקשה לא משנה את משך התור או את המחיר.", rqStyle: "סגנון", rqFade: "סוג פייד", rqBeard: "העדפות לזקן", rqChanges: "מה לשנות מהפעם הקודמת", rqNote: "הערה", rqPhoto: "תמונת השראה (תוצג לספר)", rqReview: "סיכום הבקשה", rqConfirm: "שליחה לספר", rqEdit: "עריכה", rqSent: "הבקשה נשלחה לספר ✓", rqRemove: "מחיקת הבקשה", rqHas: "יש בקשה", rqEmpty: "מלאו לפחות פרט אחד.", rqPh: { changes: "למשל: פייד נמוך ולהשאיר יותר אורך למעלה" },
      surprise: "ההפתעה שלך מ־il.cutzz", surpriseSub: "גרדו את הכרטיס כדי לחשוף את ההטבה שלכם.", surpriseOpen: "לחשיפת ההפתעה", surpriseGot: "ההטבה נשמרה בהטבות שלך ✓", surpriseHint: "גרדו כאן ✨", nSurprise: "מחכה לך הפתעה מ־il.cutzz 🎁",
      qStyle: "הסטייל שלך", qStyleSub: "מצא תספורת, מדריכים", qGift: "מתנה בסטייל", qGiftSub: "כרטיס מתנה",
      lockT: "האזור הפרטי נעול במכשיר הזה", lockS: "פתחו את MY il.cutzz מהמכשיר שממנו קבעתם תור, או קבעו תור מכאן, והכול ייפתח.", logout: "התנתקות מהמכשיר"
    },
    en: {
      title: "MY il.cutzz · My account", backSite: "Back to site", loading: "Loading…", err: "Something went wrong. Please try again.", saved: "Saved ✓", close: "Close", cancel: "Cancel",
      tabs: ["Home", "Bookings", "Club", "My cut", "Gallery"],
      hello: "Hello, <em>{n}</em>", member: "Member of il.cutzz since {d}", visits: "{n} visits",
      next: "Your next appointment", noNext: "No upcoming appointment", noNextSub: "When shall we see you again?", book: "Book now", again: "Book again", againSub: "Same service, no need to choose again",
      cal: "Calendar", waze: "Waze", maps: "Maps", cancelAppt: "Cancel booking", cancelQ: "Cancel this booking?", tooLate: "Too late to cancel online. Please call the shop.", call: "Call",
      notes: "Updates", nReminder: "Reminder: your appointment on {d} at {t}", nWaitlist: "A time matching your waitlist opened: {d} at {t}", nWaitlistGo: "Book it", nReward: "A reward is waiting: {l}", nVip: "VIP announcement",
      quick: "Quick actions", qBook: "New booking", qBookSub: "Free days & times", qWait: "Waitlist", qWaitSub: "We'll tell you", qCut: "My haircut", qCutSub: "So your barber knows", qLooks: "My gallery", qLooksSub: "Private photos",
      upcoming: "Upcoming", history: "History", noHistory: "No appointment history yet.", rate: "Rate", rated: "Rated", st: { CONFIRMED: "Confirmed", SCHEDULED: "Awaiting confirmation", CANCELLED: "Cancelled", COMPLETED: "Completed", NO_SHOW: "No-show" },
      wl: "Waitlist", wlSub: "No time that suits you? We'll tell you when one opens. Nothing is reserved automatically: whoever books first gets it.", wlSvc: "Service", wlDates: "Suitable days (up to 5)", wlFrom: "From", wlTo: "Until", wlHow: "How to notify", wlPortal: "In MY il.cutzz", wlWa: "Also by WhatsApp (when the shop is connected)", wlJoin: "Join the waitlist", wlLeave: "Leave", wlMatch: "Opened: {d} at {t}", wlActive: "Waiting", wlNone: "Choose at least one day.",
      club: "<span class=\"ilc\">il.cutzz</span> CLUB", clubOff: "The loyalty club isn't active yet. Your visits will already count when it starts.", toReward: "{n} more visits to {r}", rewardReady: "You've earned a reward! Show it at the shop.", rewards: "My rewards", noRewards: "No rewards yet.", rs: { AVAILABLE: "Available", REDEEMED: "Redeemed", EXPIRED: "Expired", VOID: "Void" }, validDays: "Valid for {n} days",
      vip: "<span class=\"ilc\">il.cutzz</span> VIP", vipSince: "Member since {d}", vipBenefits: "Your benefits", vipNot: "VIP membership is for regular clients.", vipAuto: "Join automatically after {n} completed visits ({v}/{n}).",
      friends: "Refer a friend", friendsSub: "Share your code. A new friend who books with your link and completes a visit earns you {r}.", friendGets: "Your friend gets {r}.", share: "Share", copy: "Copy", copied: "Copied", invited: "Invited", qualified: "Succeeded", pendingR: "Pending", shareText: "Book at il.cutzz with my link:",
      cut: "MY HAIRCUT", cutSub: "Save what you like and your barber sees it before your appointment. These details and the photo you pick are visible to the shop's staff.", style: "Haircut style", fade: "Fade type", guards: "Clipper guards", top: "Length on top", beard: "Beard", styling: "Styling / product", cutNotes: "Personal notes", refPhoto: "Reference photo (from your gallery)", noRef: "No photo", saveCut: "Save", updated: "Updated {d}",
      ph: { style: "e.g. Textured crop", fade: "e.g. High skin fade", guards: "e.g. 0 sides, 3 top", top: "e.g. 4 cm", beard: "e.g. Sharp line, short", styling: "e.g. Matte, wax", notes: "Anything important to you" },
      looks: "MY LOOKS", looksSub: "Completely private. Staff only see a photo you share or mark for your next visit.", upload: "Upload a photo", uploading: "Uploading…", favorite: "Favorite", shared: "Shared with my barber", forNext: "For next visit", note: "Note", del: "Delete photo", delQ: "Delete this photo permanently?", useNext: "Use for my next visit", tooBig: "The photo is too large.", limit: "You've reached the photo limit.", badImg: "That file isn't a valid image.",
      fb: "How was your visit?", fbService: "Service rating", fbText: "A few words (optional)", fbSuggest: "Suggestion (private, shop only)", fbPublic: "You may publish my review on the website", fbSend: "Send", fbThanks: "Thanks for your feedback! 🙏",
      loginT: "MY <span class=\"ilc\">il.cutzz</span>", loginH: "Your private area", loginSub: "Your bookings, club, haircut and private gallery in one place.", loginHow: "MY il.cutzz opens automatically on the device you booked from, or after opening your booking link.", loginBook: "Book an appointment", loginPhone: "View bookings by phone number", phone: "Phone number", show: "Show", notFound: "No bookings found for this number.",
      live: { pending: "Awaiting confirmation", confirmed: "Confirmed", soon: "Coming up", delay: "Running late", ready: "Come in now", completed: "Completed", cancelled: "Cancelled", no_show: "Missed" }, delayBy: "About {n} minutes late",
      cdLeft: "{s} until your haircut", cdDays: "days", cdHours: "hours", cdMins: "minutes", cdNow: "Your appointment is starting ✂️", and: " and ",
      otw: "🚶 On my way", otwDone: "The barber knows you're on your way ✓", here: "📍 I'm here", hereDone: "Checked in ✓ the barber knows you've arrived", tooEarly: "Available only close to the appointment.",
      resched: "Change time", reschedH: "Change your appointment", reschedSub: "Your current appointment stays booked until the new time is actually set.", reschedPick: "Pick a day", reschedTime: "Pick a time", reschedNone: "No free times on this day.", reschedOk: "Time changed ✓", reschedConfirm: "Move your appointment to {d} at {t}?", reschedTaken: "That time was just taken. Pick another.", reschedLate: "It's too late to change online. Please contact the shop.",
      earlier: "⏩ Earlier time", earlierH: "Want an earlier time?", earlierSub: "Pick days and a time range. When a matching time opens we'll tell you here; your current appointment stays booked until you confirm the switch.", earlierDays: "Which days", earlierFrom: "From", earlierTo: "Until", earlierSend: "Notify me", earlierOn: "You asked for an earlier time. We'll let you know.", earlierNone: "No earlier days within the booking window.",
      nEarlier: "An earlier time opened: {d} at {t}", nEarlierGo: "Move my appointment there", nEarlierQ: "Move your appointment to {d} at {t}? Your current time will be released.",
      transfer: "↪ Give to someone else", transferH: "Transfer your appointment", transferSub: "The shop needs to approve the transfer. Until then the appointment stays yours exactly as it is.", transferName: "Full name of who's coming", transferPhone: "Their phone", transferSend: "Send request", transferPending: "Transfer to {n} is waiting for the shop's approval.", transferRejected: "The transfer wasn't approved. The appointment is still yours.", transferCancel: "Cancel request", transferSent: "Request sent ✓",
      favH: "My favourites", favSub: "We use this to suggest times that suit you. Change it anytime.", favService: "Favourite service", favStaff: "Favourite barber", favDays: "Favourite days", favFrom: "Preferred hours: from", favTo: "until", favSave: "Save favourites", anyOpt: "No preference",
      eTransfer: { same_phone: "That's your number. Use the other person's number.", pending: "A transfer request is already pending.", name: "Please enter a full name.", phone: "Invalid phone number.", not_active: "This appointment can't be transferred." },
      sugH: "Recommended for you", sugBody: "Based on your visits: {s}, {d} at {t}", sugGo: "Pick the time & confirm", sugYes: "Book this time", sugWith: " with {b}", sugNote: "A real free time from the calendar. Booked only after you confirm.",
      apCard: "Appointment card", apRef: "Booking ref", apApple: "Apple / iPhone", apGoogle: "Google Calendar", apShare: "Share", apDownload: "Download card", apShareText: "See you at il.cutzz ✂️ {s} · {d} at {t}",
      rq: "Special requests", rqSub: "Tell your barber what you'd like before the appointment. It doesn't change duration or price.", rqStyle: "Style", rqFade: "Fade type", rqBeard: "Beard", rqChanges: "What to change from last time", rqNote: "Note", rqPhoto: "Inspiration photo (shown to your barber)", rqReview: "Summary", rqConfirm: "Send to barber", rqEdit: "Edit", rqSent: "Sent to your barber ✓", rqRemove: "Delete request", rqHas: "Request sent", rqEmpty: "Fill in at least one detail.", rqPh: { changes: "e.g. low fade, keep more length on top" },
      surprise: "Your il.cutzz surprise", surpriseSub: "Scratch the card to reveal your benefit.", surpriseOpen: "Reveal", surpriseGot: "Saved to your rewards ✓", surpriseHint: "Scratch here ✨", nSurprise: "A surprise from CASTEL is waiting 🎁",
      qStyle: "Your style", qStyleSub: "Haircut finder, guides", qGift: "Gift cards", qGiftSub: "Give a haircut",
      lockT: "Private area locked on this device", lockS: "Open MY il.cutzz on the device you booked from, or book from here, and everything opens.", logout: "Sign out of this device"
    }
  };
  var L = function () { return T[lang()]; };
  var fmtD = function (d, o) { return new Intl.DateTimeFormat(lang() === "he" ? "he-IL" : "en-GB", Object.assign({ timeZone: "UTC" }, o)).format(new Date(d + "T12:00:00Z")); };
  var dShort = function (d) { return fmtD(d, { weekday: "short", day: "numeric", month: "numeric" }); };
  var dLong = function (d) { return fmtD(d, { weekday: "long", day: "numeric", month: "long" }); };
  var svcName = function (s) { return !s ? "" : lang() === "en" && s.en && s.en !== s.he ? s.en : s.he; };
  var hm = function (m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  var ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    crown: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>',
    cut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.2 7.8L20 19M8.2 16.2L20 5"/></svg>',
    img: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="4" width="18" height="16" rx="1"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 5v14M5 12h14"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" width="22" height="22"><rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>'
  };

  function api(action, extra) {
    return fetch(PORTAL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: action, device: device() }, extra || {})) })
      .then(function (r) { if (action === "ics") return r.ok ? r.text() : Promise.reject(new Error("x")); return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.error || "x"); e.status = r.status; throw e; } return d; }); });
  }
  function toast(msg) { var t = document.createElement("div"); t.className = "my-toast"; t.setAttribute("role", "status"); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }

  var S = { tab: "home", data: null, err: "", phoneView: null };
  var photoUrls = {};
  function photoUrl(id) {
    if (photoUrls[id]) return Promise.resolve(photoUrls[id]);
    return fetch(PORTAL + "/photo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device: device(), id: id }) })
      .then(function (r) { if (!r.ok) throw new Error("x"); return r.blob(); }).then(function (b) { photoUrls[id] = URL.createObjectURL(b); return photoUrls[id]; });
  }
  function hydratePhotos() { root.querySelectorAll("img[data-photo]").forEach(function (img) { photoUrl(img.dataset.photo).then(function (u) { img.src = u; }).catch(function () { /* removed */ }); }); }

  // ───────── views ─────────
  function svcById(id) { return (S.data.services || []).filter(function (s) { return s.id === id; })[0]; }
  function lastRebook() { return (S.data.history || []).filter(function (a) { return a.serviceId && a.status === "COMPLETED"; })[0] || (S.data.history || []).filter(function (a) { return a.serviceId; })[0]; }
  function bookUrl(svc, date, staff, start) { return "/book/" + (svc ? "?service=" + encodeURIComponent(svc) + (staffName(staff) ? "&staff=" + encodeURIComponent(staff) : "") + (date ? "&date=" + date : "") + (start ? "&start=" + start : "") : ""); }
  function staffName(id) { var p = id && (S.data.staff || []).filter(function (x) { return x.id === id; })[0]; return p ? p.name : ""; } // only barbers who take online bookings

  function arrivalRow(n) {
    var a = n.arrival, l = L(); if (!a) return "";
    var b = "";
    if (a.arrived) b = '<span class="my-arr ok">' + l.hereDone + "</span>";
    else {
      if (a.onTheWay) b += '<span class="my-arr ok">' + l.otwDone + "</span>";
      if (a.canOnTheWay) b += '<button type="button" class="bp-btn ghost sm" data-otw="' + n.id + '">' + l.otw + "</button>";
      if (a.canCheckIn) b += '<button type="button" class="bp-btn sm" data-here="' + n.id + '">' + l.here + "</button>";
    }
    return b ? '<div class="my-row my-arrive" style="grid-column:1/-1">' + b + "</div>" : "";
  }
  function arrivalInfoHtml() {
    var a = S.data && S.data.arrivalInfo, k = lang(); if (!a) return "";
    var rows = [[k === "he" ? "כניסה" : "Entrance", a.entrance[k]], [k === "he" ? "חניה" : "Parking", a.parking[k]], [k === "he" ? "חשוב לדעת" : "Good to know", a.notes[k]]].filter(function (r) { return r[1]; });
    return rows.length ? '<dl class="bp-dl my-arrinfo">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>" : "";
  }
  function openResched(id) {
    var l = L();
    sheet('<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + l.reschedH + '</h2><p class="my-muted bp-small">' + l.reschedSub + '</p><p class="my-eyebrow" style="margin-top:14px">' + l.reschedPick + '</p><div class="my-chips" data-days><div class="bp-skel" style="height:44px"></div></div><div data-times></div>', function (box, close) {
      api("reschedule.slots", { appointmentId: id }).then(function (r) {
        var days = r.days || [];
        box.querySelector("[data-days]").innerHTML = days.length ? days.map(function (dd) { return '<button type="button" class="my-chip" data-rd="' + dd + '">' + esc(dShort(dd)) + "</button>"; }).join("") : '<p class="my-muted">' + l.reschedNone + "</p>";
      }).catch(function (x) { box.querySelector("[data-days]").innerHTML = '<p class="bp-err">' + (x.message === "too_late" ? l.reschedLate : l.err) + "</p>"; });
      box.addEventListener("click", function (e) {
        var b = e.target.closest("button"); if (!b) return;
        if (b.dataset.rd) {
          box.querySelectorAll("[data-rd]").forEach(function (x) { x.classList.toggle("on", x === b); });
          var t = box.querySelector("[data-times]"); t.innerHTML = '<div class="bp-skel" style="height:44px;margin-top:12px"></div>';
          api("reschedule.slots", { appointmentId: id, date: b.dataset.rd }).then(function (r) {
            t.innerHTML = '<p class="my-eyebrow" style="margin-top:14px">' + l.reschedTime + "</p>" + (r.slots && r.slots.length ? '<div class="my-chips">' + r.slots.map(function (x) { return '<button type="button" class="my-chip" dir="ltr" data-rs="' + x.start + '" data-day="' + b.dataset.rd + '" data-lb="' + x.label + '">' + x.label + "</button>"; }).join("") + "</div>" : '<p class="my-muted">' + l.reschedNone + "</p>");
          }).catch(function () { t.innerHTML = '<p class="bp-err">' + l.err + "</p>"; });
        } else if (b.dataset.rs) {
          if (!confirm(l.reschedConfirm.replace("{d}", dLong(b.dataset.day)).replace("{t}", b.dataset.lb))) return;
          b.disabled = true;
          api("reschedule.move", { appointmentId: id, date: b.dataset.day, start: Number(b.dataset.rs) }).then(function () { close(); toast(l.reschedOk); load(); })
            .catch(function (x) { b.disabled = false; toast(x.message === "slot_taken" ? l.reschedTaken : x.message === "too_late" ? l.reschedLate : l.err); if (x.message === "slot_taken") b.remove(); });
        }
      });
    });
  }

  function viewHome() {
    var l = L(), d = S.data, n = d.upcoming[0], h = "";
    h += '<p class="my-eyebrow">MY <span class="ilc">il.cutzz</span></p><h1 class="my-hello">' + l.hello.replace("{n}", esc(d.firstName)) + '</h1><p class="my-sub">' + esc(l.member.replace("{d}", fmtD(d.memberSince, { month: "long", year: "numeric" }))) + " · " + l.visits.replace("{n}", d.visits) + "</p>";
    h += (window.MYPLUS ? window.MYPLUS.homeTop(d) : "");
    h += '<section class="my-sec"><h2>' + l.next + "</h2>";
    if (n) {
      h += '<div class="my-card gold my-next"><div class="my-date"><b>' + Number(n.date.slice(8, 10)) + "</b><span>" + esc(fmtD(n.date, { month: "short" })) + '</span></div><div><h3>' + esc(svcName(n.service)) + '</h3><p class="my-muted">' + esc(dLong(n.date)) + ' · <span class="my-time" dir="ltr">' + n.time + "</span></p>" +
        '<p class="my-muted">' + n.durationMin + (lang() === "he" ? " דק׳" : " min") + (n.staff ? " · " + esc(n.staff) : "") + '</p><p style="margin:8px 0 0">' + liveBadge(n) + "</p></div>" +
        countdown(n) + arrivalRow(n) + '<div style="grid-column:1/-1">' + locBlock() + arrivalInfoHtml() + "</div>" +
        '<div class="my-row" style="grid-column:1/-1"><button type="button" class="my-chip" data-apcard="' + n.id + '">✦ ' + l.apCard + '</button><button type="button" class="my-chip" data-request="' + n.id + '">✂ ' + (n.hasRequest ? l.rqHas : l.rq) + '</button><button type="button" class="my-chip" data-ics="' + n.id + '">' + ICON.cal + l.cal + '</button><a class="my-chip" href="' + esc(d.shop.waze) + '" target="_blank" rel="noopener">' + ICON.pin + l.waze + '</a><a class="my-chip" href="' + esc(d.shop.maps) + '" target="_blank" rel="noopener">' + ICON.pin + l.maps + "</a>" +
        (d.shop.phone ? '<a class="my-chip" href="tel:' + esc(d.shop.phone) + '">' + ICON.phone + l.call + "</a>" : "") + (n.canCancel ? '<button type="button" class="my-chip" data-resched="' + n.id + '">↺ ' + l.resched + "</button>" + (n.earlier ? "" : '<button type="button" class="my-chip" data-earlier="' + n.id + '">' + l.earlier + "</button>") + (n.transfer && n.transfer.status === "PENDING" ? "" : '<button type="button" class="my-chip" data-transfer="' + n.id + '">' + l.transfer + "</button>") + '<button type="button" class="my-chip danger" data-cancel="' + n.id + '">' + l.cancelAppt + "</button>" : "") + "</div>" +
        (n.earlier ? '<p class="my-muted bp-small" style="grid-column:1/-1;margin:0">⏩ ' + l.earlierOn + "</p>" : "") +
        (n.transfer && n.transfer.status === "PENDING" ? '<p class="my-muted bp-small" style="grid-column:1/-1;margin:0">↪ ' + esc(l.transferPending.replace("{n}", n.transfer.toName)) + ' <button type="button" class="bp-link" data-transfer-cancel="' + n.id + '">' + l.transferCancel + "</button></p>" : n.transfer && n.transfer.status === "REJECTED" ? '<p class="my-muted bp-small" style="grid-column:1/-1;margin:0">' + l.transferRejected + "</p>" : "") + "</div>";
    } else {
      if (!(d.visitsTotal || 0) && !(d.history || []).length) h += welcomeCard();
      h += nextCutCard();
      if (d.suggestion) { var sg = d.suggestion; h += '<div class="my-card gold my-sug"><p class="my-eyebrow">✦ ' + l.sugH + "</p><h3>" + esc(l.sugBody.replace("{s}", svcName(sg.service)).replace("{d}", dLong(sg.date)).replace("{t}", sg.time) + (staffName(sg.staffId) ? l.sugWith.replace("{b}", staffName(sg.staffId)) : "")) + '</h3><p class="my-muted bp-small">' + l.sugNote + '</p><div class="my-row"><a class="bp-btn sm" href="' + bookUrl(sg.serviceId, sg.date, sg.staffId, sg.staffId ? sg.start : 0) + '">' + (staffName(sg.staffId) ? l.sugYes : l.sugGo) + "</a></div></div>"; }
      h += '<div class="my-card"><h3>' + l.noNext + '</h3><p class="my-muted">' + l.noNextSub + '</p><div class="my-row"><a class="bp-btn sm" href="/book/">' + l.book + "</a>" + (lastRebook() ? '<a class="bp-btn ghost sm" href="' + bookUrl(lastRebook().serviceId, "", lastRebook().staffId) + '">' + l.again + "</a>" : "") + "</div></div>";
    }
    h += "</section>";
    var notes = (d.notifications || []).map(function (x) {
      if (x.kind === "reminder") return '<div class="my-note"><i aria-hidden="true">⏰</i><span>' + esc(l.nReminder.replace("{d}", dShort(x.date)).replace("{t}", x.time)) + "</span></div>";
      if (x.kind === "earlier") return '<div class="my-note hot"><i aria-hidden="true">⏩</i><span>' + esc(l.nEarlier.replace("{d}", dShort(x.date)).replace("{t}", x.time)) + '</span><button type="button" class="bp-link" data-earlier-go="' + esc(x.appointmentId) + '" data-day="' + x.date + '" data-start="' + x.start + '" data-lb="' + x.time + '">' + l.nEarlierGo + "</button></div>";
      if (x.kind === "waitlist") return '<div class="my-note hot"><i aria-hidden="true">✨</i><span>' + esc(l.nWaitlist.replace("{d}", dShort(x.date)).replace("{t}", x.time)) + '</span><a class="bp-link" href="' + bookUrl(x.serviceId, x.date) + '">' + l.nWaitlistGo + "</a></div>";
      if (x.kind === "surprise") return '<div class="my-note hot"><i aria-hidden="true">🎁</i><span>' + l.nSurprise + '</span><button type="button" class="bp-link" data-scratch="' + x.id + '">' + l.surpriseOpen + "</button></div>";
      if (x.kind === "reward") return '<div class="my-note hot"><i aria-hidden="true">🎁</i><span>' + esc(l.nReward.replace("{l}", x.label)) + "</span></div>";
      if (x.kind === "nextcut" || x.kind === "consult") return p4Note(x);
      if (x.kind === "birthday") return p5Note(x);
      if (x.kind === "support") return (window.MYPLUS ? window.MYPLUS.supportNote(x) : "");
      if (x.kind === "vip") return '<div class="my-note"><i aria-hidden="true">👑</i><span><b>' + l.nVip + "</b><br>" + esc(x.text) + "</span></div>";
      return "";
    }).join("");
    if (notes) h += '<section class="my-sec"><h2>' + l.notes + '</h2><div class="my-notes">' + notes + "</div></section>";
    var rb = lastRebook();
    h += '<section class="my-sec"><h2>' + l.quick + '</h2><div class="my-quick">' +
      '<a class="my-q" href="/book/">' + ICON.plus + "<b>" + l.qBook + "</b><small>" + l.qBookSub + "</small></a>" +
      (rb ? '<a class="my-q" href="' + bookUrl(rb.serviceId, "", rb.staffId) + '">' + ICON.repeat + "<b>" + l.again + "</b><small>" + esc(svcName(rb.service)) + "</small></a>" : '<button type="button" class="my-q" data-tab="appts" data-focus="wl">' + ICON.clock + "<b>" + l.qWait + "</b><small>" + l.qWaitSub + "</small></button>") +
      '<button type="button" class="my-q" data-tab="cut">' + ICON.cut + "<b>" + l.qCut + "</b><small>" + l.qCutSub + "</small></button>" +
      '<button type="button" class="my-q" data-tab="looks">' + ICON.img + "<b>" + l.qLooks + "</b><small>" + l.qLooksSub + "</small></button>" +
      p4Quick() +
      '<a class="my-q" href="/style/">' + ICON.cut + "<b>" + l.qStyle + "</b><small>" + l.qStyleSub + "</small></a>" +
      (d.giftsEnabled ? '<a class="my-q" href="/gift/">' + ICON.crown + "<b>" + l.qGift + "</b><small>" + l.qGiftSub + "</small></a>" : "") + "</div></section>";
    h += '<div data-mx="prefs"></div>' + (window.MYPLUS ? window.MYPLUS.homeHelp(d) : "");
    if (d.models && d.models.length) {
      var MST = lang() === "he" ? { PENDING_APPROVAL: "ממתין לאישור", APPROVED: "הבקשה אושרה", REJECTED: "הבקשה נדחתה", ALT_PROPOSED: "הוצע מועד חלופי", CANCELLED: "הבקשה בוטלה", EXPIRED: "תוקף הבקשה פג" } : { PENDING_APPROVAL: "Awaiting approval", APPROVED: "Approved", REJECTED: "Declined", ALT_PROPOSED: "Alternative proposed", CANCELLED: "Cancelled", EXPIRED: "Expired" };
      h += '<section class="my-sec"><h2>il.cutzz MODEL</h2><div class="my-card gold">' + d.models.map(function (m) {
        return '<div class="my-appt"><b>' + (lang() === "he" ? "בקשת מודליסט" : "Hair-model request") + '</b><div class="my-appt-act"><span class="my-live ' + (m.status === "APPROVED" ? "ready" : m.status === "PENDING_APPROVAL" ? "delay" : "cancelled") + '">' + esc(MST[m.status] || m.status) + '</span></div><p class="my-muted">' + esc(dShort(m.date)) + ' · <span dir="ltr">' + m.time + "</span>" + (m.reason ? " · " + esc(m.reason) : "") + (m.alt ? ' · <a class="bp-link" href="/model/?date=' + esc(m.alt.date) + '">' + esc(dShort(m.alt.date)) + " " + esc(m.alt.time) + "</a>" : "") + "</p></div>";
      }).join("") + "</div></section>";
    }
    if (d.recurring && d.recurring.series && d.recurring.series.some(function (s) { return s.status === "ACTIVE"; })) {
      var he2 = lang() === "he";
      h += '<section class="my-sec"><h2>' + (he2 ? "התור הקבוע שלי" : "My regular appointment") + '</h2><div class="my-card gold">' + d.recurring.series.filter(function (s) { return s.status === "ACTIVE"; }).map(function (s) {
        return '<div class="my-appt"><b>🔁 ' + esc(svcName(s.service)) + " · " + esc(s.label) + '</b><div class="my-appt-act"><button type="button" class="my-chip danger" data-end-series="' + s.id + '">' + (he2 ? "ביטול התור הקבוע" : "End") + '</button></div><p class="my-muted">' +
          (s.next.length ? (he2 ? "הבאים: " : "Next: ") + esc(s.next.map(dShort).join(", ")) : "") + (s.skipped.length ? '<br><span style="color:#f1d39b">' + (he2 ? "לא היה פנוי ב: " : "Not available on: ") + esc(s.skipped.map(dShort).join(", ")) + (he2 ? " (צרו קשר לתיאום)" : " (contact us)") + "</span>" : "") + "</p></div>";
      }).join("") + "</div></section>";
    }
    if (d.referral) h += '<section class="my-sec"><h2>' + l.friends + "</h2>" + referralCard(d.referral) + "</section>";
    if (d.club) h += '<section class="my-sec">' + clubCard() + "</section>";
    if (d.vip && d.vip.member) h += '<section class="my-sec">' + vipCard() + "</section>";
    return h;
  }

  // ── live status (only real data: system status + what the shop set) ──
  function liveBadge(a) {
    var l = L(), st = a.live || "confirmed";
    return '<span class="my-live ' + st + '">' + esc(l.live[st] || st) + (st === "delay" && a.delayMin ? " · " + esc(l.delayBy.replace("{n}", a.delayMin)) : "") + "</span>";
  }
  // ── countdown to the real appointment time (absolute timestamp → right in any timezone) ──
  function countParts(ms) { var m = Math.max(0, Math.floor(ms / 60000)); return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 }; }
  function countText(at) {
    var l = L(), left = at - Date.now();
    if (left <= 0) return l.cdNow;
    var p = countParts(left), parts = [];
    var he = lang() === "he", one = function (n, sg, pl) { return n === 1 ? sg : n + " " + pl; };
    if (p.d) parts.push(one(p.d, he ? "יום אחד" : "1 day", l.cdDays));
    if (p.h) parts.push(one(p.h, he ? "שעה אחת" : "1 hour", l.cdHours));
    parts.push(one(p.m, he ? "דקה אחת" : "1 minute", l.cdMins));
    var txt = parts.length > 1 ? parts.slice(0, -1).join(", ") + l.and + parts[parts.length - 1] : parts[0];
    return l.cdLeft.replace("{s}", txt);
  }
  function countdown(n) {
    if (!n.startsAtMs || n.live === "cancelled" || n.startsAtMs < Date.now() - 3600000) return "";
    var l = L(), p = countParts(n.startsAtMs - Date.now());
    return '<div style="grid-column:1/-1" data-countdown="' + n.startsAtMs + '"><div class="my-count" aria-hidden="true"><div><b data-cd="d">' + p.d + "</b><span>" + l.cdDays + '</span></div><div><b data-cd="h">' + p.h + "</b><span>" + l.cdHours + '</span></div><div><b data-cd="m">' + p.m + "</b><span>" + l.cdMins + '</span></div></div><p class="my-count-line" data-cd-line>' + esc(countText(n.startsAtMs)) + "</p></div>";
  }
  setInterval(function () {
    root.querySelectorAll("[data-countdown]").forEach(function (el) {
      var at = +el.dataset.countdown, p = countParts(at - Date.now());
      el.querySelector('[data-cd="d"]').textContent = p.d; el.querySelector('[data-cd="h"]').textContent = p.h; el.querySelector('[data-cd="m"]').textContent = p.m;
      el.querySelector("[data-cd-line]").textContent = countText(at);
    });
  }, 20000);

  function apptById(id) { return (S.data.upcoming || []).filter(function (a) { return a.id === id; })[0]; }
  // ── digital appointment card ──
  function openApCard(id) {
    var l = L(), a = apptById(id); if (!a) return;
    var name = S.data.name || "";
    sheet('<div class="apc"><div class="apc-top"><img src="/images/logo-mark.png" alt="il.cutzz"><span class="apc-ref">' + l.apRef + " · " + esc(a.ref) + '</span></div><h3>' + esc(svcName(a.service)) + '</h3><div class="apc-when"><b dir="ltr">' + a.time + '</b><span class="my-muted">' + esc(dLong(a.date)) + "</span></div>" +
      '<p style="margin:12px 0 0">' + liveBadge(a) + '</p><p class="my-muted" style="margin:10px 0 0">📍 ' + (lang() === "he" ? ADDR.he : ADDR.en) + '</p><div class="apc-name"><span>' + esc(name) + "</span><span>" + a.durationMin + (lang() === "he" ? " דק׳" : " min") + "</span></div></div>" +
      '<div class="my-row"><button type="button" class="my-chip" data-ics-sheet>' + ICON.cal + l.apApple + '</button><a class="my-chip" href="' + esc(a.google) + '" target="_blank" rel="noopener">' + ICON.cal + l.apGoogle + "</a>" +
      '<button type="button" class="my-chip" data-share-appt>' + l.apShare + '</button><button type="button" class="my-chip" data-download>' + l.apDownload + "</button></div>" + locBlock(), function (box) {
      box.addEventListener("click", function (e) {
        var t = e.target.closest("button"); if (!t) return;
        if (t.hasAttribute("data-ics-sheet")) downloadIcs(a.id);
        else if (t.hasAttribute("data-share-appt")) {
          // Shares only what and when — never the private booking link or personal details.
          var text = l.apShareText.replace("{s}", svcName(a.service)).replace("{d}", dShort(a.date)).replace("{t}", a.time);
          if (navigator.share) navigator.share({ title: "il.cutzz", text: text }).catch(function () { /* cancelled */ });
          else if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { toast(l.copied); });
        } else if (t.hasAttribute("data-download")) drawCard(a, name);
      });
    });
  }
  function drawCard(a, name) {
    var l = L(), c = document.createElement("canvas"), W = 1080, H = 640; c.width = W; c.height = H;
    var g = c.getContext("2d"), grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, "#1b1d21"); grd.addColorStop(1, "#060708");
    g.fillStyle = grd; g.fillRect(0, 0, W, H); g.strokeStyle = "rgba(200,205,212,.6)"; g.lineWidth = 3; g.strokeRect(18, 18, W - 36, H - 36);
    var rtl = lang() === "he", x = rtl ? W - 70 : 70; g.textAlign = rtl ? "right" : "left"; try { g.direction = rtl ? "rtl" : "ltr"; } catch (e) { /* old browsers */ }
    g.fillStyle = "#C8CDD4"; g.font = "600 26px Manrope, sans-serif"; g.fillText("il.cutzz", x, 90);
    g.fillStyle = "#F5F3EF"; g.font = "300 64px Heebo, sans-serif"; g.fillText(svcName(a.service), x, 230);
    g.fillStyle = "#F2F4F7"; g.font = "400 96px 'Cormorant Garamond', serif"; g.fillText(a.time, x, 360);
    g.fillStyle = "#A6A29B"; g.font = "300 36px Heebo, sans-serif"; g.fillText(dLong(a.date), x, 420);
    g.fillStyle = "#EAE2D5"; g.font = "300 32px Heebo, sans-serif"; g.fillText(name, x, 545);
    g.fillStyle = "#C8CDD4"; g.font = "500 24px Manrope, sans-serif"; g.textAlign = rtl ? "left" : "right"; g.fillText(l.apRef + " " + a.ref, rtl ? 70 : W - 70, 545);
    c.toBlob(function (b) { var u = URL.createObjectURL(b), el = document.createElement("a"); el.href = u; el.download = "castel-appointment.png"; document.body.appendChild(el); el.click(); el.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); }, "image/png");
  }
  function downloadIcs(id) {
    api("ics", { appointmentId: id }).then(function (txt) { var el = document.createElement("a"); el.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); el.download = "castel-appointment.ics"; document.body.appendChild(el); el.click(); el.remove(); }).catch(function () { toast(L().err); });
  }
  // ── special requests (summary before sending) ──
  function openRequest(id) {
    var l = L(), a = apptById(id); if (!a) return;
    sheet('<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + l.rq + '</h2><p class="my-muted">' + esc(svcName(a.service)) + " · " + esc(dShort(a.date)) + " " + a.time + '</p><div data-rq><div class="my-skel"></div></div>', function (box, close) {
      var host = box.querySelector("[data-rq]"), cur = {}, photoData = "";
      function form() {
        host.innerHTML = '<p class="my-muted" style="margin:6px 0 10px">' + l.rqSub + '</p><form class="my-form" novalidate>' +
          [["style", l.rqStyle, ""], ["fade", l.rqFade, ""], ["beard", l.rqBeard, ""], ["changes", l.rqChanges, l.rqPh.changes]].map(function (f) { return '<label class="bp-field">' + f[1] + '<input name="' + f[0] + '" maxlength="' + (f[0] === "changes" ? 300 : 120) + '" value="' + esc(cur[f[0]] || "") + '" placeholder="' + esc(f[2]) + '"></label>'; }).join("") +
          '<label class="bp-field">' + l.rqNote + '<textarea name="note" maxlength="600" rows="2">' + esc(cur.note || "") + "</textarea></label>" +
          '<label class="bp-field">' + l.rqPhoto + '<input type="file" name="photo" accept="image/*"></label>' + (cur.photoId && !photoData ? '<div class="my-ph" style="max-width:120px"><img data-photo="' + esc(cur.photoId) + '" alt=""></div>' : "") +
          '<p class="bp-err" role="alert" hidden></p><button class="bp-btn" type="submit">' + l.rqReview + "</button>" + (cur.updatedAt ? '<button type="button" class="bp-link" data-rq-del style="color:#f0c7c2">' + l.rqRemove + "</button>" : "") + "</form>";
        host.querySelectorAll("img[data-photo]").forEach(function (im) { photoUrl(im.dataset.photo).then(function (u) { im.src = u; }).catch(function () { /* ignore */ }); });
        var f = host.querySelector("form");
        f.photo.addEventListener("change", function () { if (f.photo.files[0]) resizeImage(f.photo.files[0]).then(function (d) { photoData = d; }).catch(function () { toast(l.badImg); }); });
        f.addEventListener("submit", function (e) {
          e.preventDefault();
          ["style", "fade", "beard", "changes", "note"].forEach(function (k) { cur[k] = f[k].value.trim(); });
          if (!cur.style && !cur.fade && !cur.beard && !cur.changes && !cur.note && !photoData && !cur.photoId) { var er = f.querySelector(".bp-err"); er.textContent = l.rqEmpty; er.hidden = false; return; }
          summary();
        });
        var del = host.querySelector("[data-rq-del]");
        if (del) del.addEventListener("click", function () { api("request.remove", { appointmentId: id }).then(function () { close(); load(); }).catch(function () { toast(l.err); }); });
      }
      function summary() {
        var rows = [[l.rqStyle, cur.style], [l.rqFade, cur.fade], [l.rqBeard, cur.beard], [l.rqChanges, cur.changes], [l.rqNote, cur.note]].filter(function (r) { return r[1]; });
        host.innerHTML = '<p class="my-eyebrow" style="margin-top:10px">' + l.rqReview + '</p><div class="my-card">' + rows.map(function (r) { return '<div class="my-toggle"><span class="my-muted">' + esc(r[0]) + "</span><span>" + esc(r[1]) + "</span></div>"; }).join("") +
          (photoData ? '<img src="' + photoData + '" alt="" style="max-height:160px;margin-top:10px">' : "") + '</div><div class="my-row"><button type="button" class="bp-btn ghost sm" data-rq-edit>' + l.rqEdit + '</button><button type="button" class="bp-btn sm" data-rq-send>' + l.rqConfirm + "</button></div>";
        host.querySelector("[data-rq-edit]").addEventListener("click", form);
        host.querySelector("[data-rq-send]").addEventListener("click", function (e) {
          e.target.disabled = true;
          var body = { style: cur.style, fade: cur.fade, beard: cur.beard, changes: cur.changes, note: cur.note, photoId: photoData ? "" : (cur.photoId || "") };
          if (photoData) body.photo = photoData;
          api("request.save", { appointmentId: id, request: body }).then(function () { close(); toast(l.rqSent); load(); }).catch(function (x) { e.target.disabled = false; toast(x.message === "too_late" ? l.tooLate : x.message === "too_big" ? l.tooBig : l.err); });
        });
      }
      api("request.get", { appointmentId: id }).then(function (r) { cur = r.request || {}; form(); }).catch(function () { form(); });
    });
  }
  // ── surprise: a visual reveal of a benefit already assigned on the server ──
  function openScratch(id) {
    var l = L();
    sheet('<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + l.surprise + '</h2><p class="my-muted">' + l.surpriseSub + '</p><div class="scratch"><div><p class="my-eyebrow"><span class="ilc">il.cutzz</span></p><p class="prize" data-prize>…</p></div><canvas aria-label="' + l.surpriseHint + '"></canvas></div><p class="my-muted" data-after style="text-align:center;margin-top:12px"></p><div class="my-row" style="justify-content:center"><button type="button" class="bp-btn ghost sm" data-reveal-all>' + l.surpriseOpen + "</button></div>", function (box) {
      var cv = box.querySelector("canvas"), ctx = cv.getContext("2d"), revealed = false, prize = null;
      api("surprise.reveal", { id: id }).then(function (r) { prize = r; box.querySelector("[data-prize]").textContent = r.label; }).catch(function () { box.querySelector("[data-prize]").textContent = l.err; });
      function size() {
        var r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2;
        var g = ctx.createLinearGradient(0, 0, cv.width, cv.height); g.addColorStop(0, "#b8935e"); g.addColorStop(0.5, "#e8d1a6"); g.addColorStop(1, "#9c7745");
        ctx.fillStyle = g; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = "rgba(11,11,11,.75)"; ctx.font = "600 " + Math.round(cv.width / 16) + "px Heebo, sans-serif"; ctx.textAlign = "center"; ctx.fillText(l.surpriseHint, cv.width / 2, cv.height / 2 + 10);
      }
      requestAnimationFrame(size);
      function done() { if (revealed) return; revealed = true; cv.style.transition = "opacity .5s"; cv.style.opacity = "0"; setTimeout(function () { cv.remove(); }, 500); box.querySelector("[data-after]").textContent = l.surpriseGot; var rb = box.querySelector("[data-reveal-all]"); if (rb) rb.remove(); load(); }
      function scratch(e) { var r = cv.getBoundingClientRect(); ctx.globalCompositeOperation = "destination-out"; ctx.beginPath(); ctx.arc((e.clientX - r.left) * 2, (e.clientY - r.top) * 2, 46, 0, Math.PI * 2); ctx.fill(); }
      var down = false, moves = 0;
      cv.addEventListener("pointerdown", function (e) { down = true; scratch(e); });
      cv.addEventListener("pointermove", function (e) { if (!down) return; scratch(e); if (++moves > 45 && prize) done(); });
      window.addEventListener("pointerup", function () { down = false; });
      box.querySelector("[data-reveal-all]").addEventListener("click", function () { if (prize) done(); });
    });
  }

  function apptRow(a, upcoming) {
    var l = L(), act = "";
    if (upcoming) act = '<button type="button" class="my-chip" data-apcard="' + a.id + '">✦ ' + l.apCard + '</button><button type="button" class="my-chip" data-request="' + a.id + '">✂ ' + (a.hasRequest ? l.rqHas : l.rq) + '</button><button type="button" class="my-chip" data-ics="' + a.id + '">' + ICON.cal + l.cal + "</button>" + (a.canCancel ? '<button type="button" class="my-chip danger" data-cancel="' + a.id + '">' + l.cancel + "</button>" : "");
    else {
      if (a.serviceId) act += '<a class="my-chip" href="' + bookUrl(a.serviceId, "", a.staffId) + (a.status === "COMPLETED" ? "&replay=" + a.date : "") + '">' + ICON.repeat + (a.status === "COMPLETED" ? P().replay : l.again) + "</a>";
      if (a.status === "COMPLETED") act += a.myRating ? '<button type="button" class="my-chip" data-myrate="' + a.id + '">' + esc(P().myRated.replace("{n}", a.myRating)) + "</button>" : '<button type="button" class="my-chip" data-myrate="' + a.id + '">✎ ' + P().myRate + "</button>";
      if (a.canReview) act += '<button type="button" class="my-chip" data-rate="' + a.id + '">★ ' + l.rate + "</button>";
      else if (a.rating) act += '<span class="my-stars" aria-label="' + l.rated + " " + a.rating + '/5">' + "★★★★★".slice(0, a.rating) + "</span>";
    }
    return '<div class="my-appt"><b>' + esc(svcName(a.service)) + '</b><div class="my-appt-act">' + act + '</div><p class="my-muted">' + esc(dShort(a.date)) + ' · <span dir="ltr">' + a.time + "</span> · " + (upcoming && a.live ? liveBadge(a) : (l.st[a.status] || a.status)) + (a.price ? " · ₪" + a.price : "") + "</p></div>";
  }

  function viewAppts() {
    var l = L(), d = S.data, h = '<h1 class="my-hello">' + l.tabs[1] + "</h1>";
    h += '<section class="my-sec"><h2>' + l.upcoming + '</h2><div class="my-card">' + (d.upcoming.length ? d.upcoming.map(function (a) { return apptRow(a, true); }).join("") : '<p class="my-muted">' + l.noNext + '</p><div class="my-row"><a class="bp-btn sm" href="/book/">' + l.book + "</a></div>") + "</div></section>";
    h += '<section class="my-sec" id="wl"><h2>' + l.wl + '</h2><div class="my-card">' + waitlistBlock() + "</div></section>";
    h += '<section class="my-sec"><h2>' + l.history + '</h2><div class="my-card">' + (d.history.length ? d.history.map(function (a) { return apptRow(a, false); }).join("") : '<p class="my-muted">' + l.noHistory + "</p>") + "</div></section>";
    return h;
  }

  function waitlistBlock() {
    var l = L(), d = S.data, h = '<p class="my-muted">' + l.wlSub + "</p>";
    (d.waitlist || []).forEach(function (w) {
      var s = svcById(w.serviceId);
      h += '<div class="my-appt"><b>' + esc(s ? svcName(s) : "") + '</b><div class="my-appt-act">' + (w.match ? '<a class="bp-btn sm" href="' + bookUrl(w.serviceId, w.match.date) + '">' + l.nWaitlistGo + "</a>" : "") + '<button type="button" class="my-chip" data-leave="' + w.id + '">' + l.wlLeave + '</button></div><p class="my-muted">' +
        esc(w.dates.map(dShort).join(", ")) + ' · <span dir="ltr">' + hm(w.from) + "–" + hm(w.to) + "</span> · " + (w.match ? '<span style="color:var(--gold2)">' + esc(l.wlMatch.replace("{d}", dShort(w.match.date)).replace("{t}", w.match.time)) + "</span>" : l.wlActive) + "</p></div>";
    });
    var days = [], now = new Date();
    for (var i = 0; i < 14; i++) { var x = new Date(now.getTime() + i * 864e5); var ds = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(x); if (x.getDay() !== 6) days.push(ds); }
    var hours = []; for (var m = 7 * 60; m <= 23 * 60; m += 30) hours.push(m);
    var opt = function (sel) { return hours.map(function (m) { return '<option value="' + m + '"' + (m === sel ? " selected" : "") + ">" + hm(m) + "</option>"; }).join(""); };
    h += '<form class="my-form two" id="wlForm" style="margin-top:14px" novalidate><label class="bp-field full">' + l.wlSvc + '<select name="serviceId">' + (d.services || []).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(svcName(s)) + "</option>"; }).join("") + "</select></label>" +
      '<fieldset class="full" style="border:0;padding:0;margin:0"><legend class="bp-field" style="margin-bottom:6px">' + l.wlDates + '</legend><div class="my-dates">' + days.map(function (ds) { return '<label><input type="checkbox" name="dates" value="' + ds + '">' + esc(dShort(ds)) + "</label>"; }).join("") + "</div></fieldset>" +
      '<label class="bp-field">' + l.wlFrom + '<select name="fromMin">' + opt(16 * 60) + '</select></label><label class="bp-field">' + l.wlTo + '<select name="toMin">' + opt(20 * 60) + "</select></label>" +
      '<label class="bp-field full">' + l.wlHow + '<select name="notify"><option value="portal">' + l.wlPortal + '</option><option value="whatsapp">' + l.wlWa + "</option></select></label>" +
      '<p class="bp-err full" role="alert" hidden></p><button class="bp-btn full" type="submit">' + l.wlJoin + "</button></form>";
    return h;
  }

  function clubCard() {
    var l = L(), c = S.data.club;
    if (!c) return '<div class="my-card"><p class="my-eyebrow">' + l.club + '</p><p class="my-muted">' + l.clubOff + "</p></div>";
    var reward = lang() === "en" ? c.rewardEn : c.reward, stamps = "";
    for (var i = 0; i < c.required; i++) stamps += '<span class="my-stamp' + (i < c.inCard ? " on" : "") + (i === c.required - 1 && i >= c.inCard ? " gift" : "") + '" aria-hidden="true"></span>';
    var avail = (S.data.rewards || []).filter(function (r) { return r.status === "AVAILABLE"; }).length;
    return '<div class="my-club" role="group" aria-label="' + l.club.replace(/<[^>]+>/g, "") + " " + c.inCard + "/" + c.required + '"><div class="my-club-top"><div><p class="my-club-name"><span class="ilc">il.cutzz</span> CLUB</p><p class="my-muted" style="margin-top:6px">' + esc(S.data.name) + '</p></div><div class="my-club-big">' + c.inCard + '<small style="font-size:.45em;color:var(--muted)">/' + c.required + "</small></div></div>" +
      '<div class="my-stamps" style="grid-template-columns:repeat(' + Math.min(c.required, 5) + ',1fr)">' + stamps + "</div>" +
      '<div class="my-club-foot"><span>' + (avail ? l.rewardReady : esc(l.toReward.replace("{n}", c.remaining).replace("{r}", reward))) + "</span><span>" + l.visits.replace("{n}", c.visits) + "</span></div>" +
      (c.conditions ? '<p class="my-muted" style="margin-top:10px;font-size:12px">' + esc(c.conditions) + "</p>" : "") + "</div>";
  }
  function vipCard() {
    var l = L(), v = S.data.vip;
    if (!v) return "";
    if (!v.member) return '<div class="my-card"><p class="my-eyebrow">' + l.vip + '</p><p class="my-muted">' + l.vipNot + (v.autoMinVisits ? " " + esc(l.vipAuto.replace(/\{n\}/g, v.autoMinVisits).replace("{v}", Math.min(v.visits, v.autoMinVisits))) : "") + "</p></div>";
    return '<div class="my-vip" role="img" aria-label="il.cutzz VIP ' + esc(S.data.name) + '"><div class="my-vip-top"><span class="my-vip-word">VIP</span><span class="my-vip-chip" aria-hidden="true"></span></div><div><p class="my-vip-name">' + esc(S.data.name) + '</p><p class="my-vip-since">il.cutzz · ' + esc(l.vipSince.replace("{d}", fmtD(v.since, { month: "long", year: "numeric" }))) + "</p></div></div>" +
      (v.benefits && v.benefits.length ? '<div class="my-card" style="margin-top:14px"><h3>' + l.vipBenefits + '</h3><ul class="my-benefits">' + v.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul></div>" : "");
  }

  // il.cutzz FRIENDS card — used in the club tab, on the home screen and in the phone-number view.
  function referralCard(r) {
    var l = L();
    S.ref = r;
    return '<div class="my-card gold"><p class="my-muted">' + esc(l.friendsSub.replace("{r}", r.reward || (lang() === "he" ? "הטבה" : "a reward"))) + (r.friendReward ? " " + esc(l.friendGets.replace("{r}", r.friendReward)) : "") + "</p>" +
      '<div class="my-code"><b>' + esc(r.code) + '</b><span style="display:flex;gap:8px">' + (navigator.share ? '<button type="button" class="my-chip" data-share>' + l.share + "</button>" : "") + '<button type="button" class="my-chip" data-copy>' + l.copy + "</button></span></div>" +
      '<div class="my-stats"><div><b>' + r.invited + "</b><span>" + l.invited + "</span></div><div><b>" + r.qualified + "</b><span>" + l.qualified + "</span></div><div><b>" + r.pending + "</b><span>" + l.pendingR + "</span></div></div>" +
      (r.conditions ? '<p class="my-muted" style="margin-top:10px;font-size:12px">' + esc(r.conditions) + "</p>" : "") + "</div>";
  }

  function viewClub() {
    var l = L(), d = S.data, h = '<h1 class="my-hello">' + l.tabs[2] + "</h1>";
    h += '<section class="my-sec">' + clubCard() + "</section>" + loyaltySections();
    if (d.club || (d.rewards || []).length) {
      h += '<section class="my-sec"><h2>' + l.rewards + '</h2><div class="my-card">' + ((d.rewards || []).length ? d.rewards.map(function (r) {
        if (r.hidden) return '<div class="my-reward"><span>🎁 ' + l.surprise + '</span><button type="button" class="bp-btn sm" data-scratch="' + r.id + '">' + l.surpriseOpen + "</button></div>";
        return '<div class="my-reward"><span>' + esc(r.label) + '<br><small class="my-muted">' + esc(dShort(r.earnedAt)) + (r.expiresAt && r.status === "AVAILABLE" ? " · " + esc(dShort(r.expiresAt)) : "") + '</small></span><span class="my-st' + (r.status === "AVAILABLE" ? " on" : "") + '">' + (l.rs[r.status] || r.status) + "</span></div>";
      }).join("") : '<p class="my-muted">' + l.noRewards + "</p>") + "</div></section>";
    }
    if (d.vip) h += '<section class="my-sec"><h2>' + l.vip + "</h2>" + vipCard() + "</section>";
    if (d.referral) h += '<section class="my-sec"><h2>' + l.friends + "</h2>" + referralCard(d.referral) + "</section>";
    return h;
  }

  function viewCut() {
    var l = L(), p = S.data.haircut || {}, photos = S.data.photos || [], f = function (k, label, ph) { return '<label class="bp-field">' + label + '<input name="' + k + '" maxlength="80" value="' + esc(p[k] || "") + '" placeholder="' + esc(ph) + '"></label>'; };
    return '<h1 class="my-hello">' + l.cut + '</h1><p class="my-sub">' + l.cutSub + "</p>" +
      '<form class="my-form two my-card" id="cutForm" style="margin-top:18px" novalidate>' +
      f("style", l.style, l.ph.style) + f("fade", l.fade, l.ph.fade) + f("guards", l.guards, l.ph.guards) + f("topLength", l.top, l.ph.top) + f("beard", l.beard, l.ph.beard) + f("styling", l.styling, l.ph.styling) +
      '<label class="bp-field full">' + l.cutNotes + '<textarea name="notes" maxlength="800" placeholder="' + esc(l.ph.notes) + '">' + esc(p.notes || "") + "</textarea></label>" +
      '<label class="bp-field full">' + l.refPhoto + '<select name="photoId"><option value="">' + l.noRef + "</option>" + photos.map(function (x, i) { return '<option value="' + x.id + '"' + (p.photoId === x.id ? " selected" : "") + ">" + esc(x.note || (lang() === "he" ? "תמונה " : "Photo ") + (photos.length - i)) + " · " + esc(dShort(x.date)) + "</option>"; }).join("") + "</select></label>" +
      (p.photoId ? '<div class="full" style="max-width:180px"><div class="my-ph"><img data-photo="' + esc(p.photoId) + '" alt=""></div></div>' : "") +
      '<p class="my-saved full" aria-live="polite">' + (p.updatedAt ? esc(l.updated.replace("{d}", dShort(p.updatedAt))) : "") + '</p><button class="bp-btn full" type="submit">' + l.saveCut + "</button></form>" + hairSection() + goalsSection() + routineSection() + favForm() + reminderSection() + consultSection();
  }
  function favForm() {
    var l = L(), fv = S.data.favorites || {}, he = lang() === "he", days = he ? ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var hours = []; for (var h = 7; h <= 23; h++) hours.push(h);
    var opt = function (v, cur, label) { return '<option value="' + v + '"' + (String(cur) === String(v) ? " selected" : "") + ">" + label + "</option>"; };
    return '<section class="my-sec"><h2>' + l.favH + '</h2><p class="my-muted">' + l.favSub + '</p><form class="my-form two my-card" id="favForm" style="margin-top:12px" novalidate>' +
      '<label class="bp-field">' + l.favService + '<select name="serviceId">' + opt("", fv.serviceId || "", l.anyOpt) + (S.data.services || []).filter(function (x) { return !x.premiumOnly; }).map(function (x) { return opt(x.id, fv.serviceId, esc(svcName(x))); }).join("") + "</select></label>" +
      ((S.data.staff || []).length > 1 ? '<label class="bp-field">' + l.favStaff + '<select name="staffId">' + opt("", fv.staffId || "", l.anyOpt) + S.data.staff.map(function (x) { return opt(x.id, fv.staffId, esc(x.name)); }).join("") + "</select></label>" : "") +
      '<fieldset class="bp-field full" style="border:0;padding:0;margin:0"><legend>' + l.favDays + '</legend><div class="my-chips">' + days.map(function (d, i) { return '<label class="my-chip"><input type="checkbox" name="days" value="' + i + '"' + ((fv.days || []).indexOf(i) >= 0 ? " checked" : "") + "> " + d + "</label>"; }).join("") + "</div></fieldset>" +
      '<label class="bp-field">' + l.favFrom + '<select name="fromMin">' + opt("", fv.fromMin == null ? "" : fv.fromMin, l.anyOpt) + hours.map(function (x) { return opt(x * 60, fv.fromMin, (x < 10 ? "0" : "") + x + ":00"); }).join("") + "</select></label>" +
      '<label class="bp-field">' + l.favTo + '<select name="toMin">' + opt("", fv.toMin == null ? "" : fv.toMin, l.anyOpt) + hours.map(function (x) { return opt(x * 60, fv.toMin, (x < 10 ? "0" : "") + x + ":00"); }).join("") + "</select></label>" +
      '<button class="bp-btn full" type="submit">' + l.favSave + "</button></form></section>";
  }
  function openEarlier(id) {
    var l = L(), n = S.data.upcoming.filter(function (x) { return x.id === id; })[0]; if (!n) return;
    var today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date()), ds = [];
    for (var i = 0; i < 31 && ds.length < 7; i++) { var dd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(Date.now() + i * 864e5)); if (dd > n.date) break; if (dd >= today) ds.push(dd); }
    var hours = []; for (var h = 7; h <= 23; h++) hours.push(h);
    var sel = function (name, def) { return '<select name="' + name + '">' + hours.map(function (x) { return '<option value="' + x * 60 + '"' + (x === def ? " selected" : "") + ">" + (x < 10 ? "0" : "") + x + ":00</option>"; }).join("") + "</select>"; };
    sheet('<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + l.earlierH + '</h2><p class="my-muted bp-small">' + l.earlierSub + "</p>" + (ds.length ? '<form class="my-form" id="earlierForm" novalidate><fieldset style="border:0;padding:0;margin:0"><legend class="my-eyebrow">' + l.earlierDays + '</legend><div class="my-chips">' + ds.map(function (d) { return '<label class="my-chip"><input type="checkbox" name="d" value="' + d + '" checked> ' + esc(dShort(d)) + "</label>"; }).join("") + '</div></fieldset><div class="my-form two" style="margin:0"><label class="bp-field">' + l.earlierFrom + sel("fromMin", 8) + '</label><label class="bp-field">' + l.earlierTo + sel("toMin", 22) + '</label></div><p class="bp-err" hidden></p><button class="bp-btn" type="submit">' + l.earlierSend + "</button></form>" : '<p class="my-muted">' + l.earlierNone + "</p>"), function (box, close) {
      var f = box.querySelector("#earlierForm"); if (!f) return;
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var dates = [].slice.call(f.querySelectorAll("[name=d]:checked")).map(function (x) { return x.value; }), er = f.querySelector(".bp-err");
        if (!dates.length || +f.toMin.value <= +f.fromMin.value) { er.textContent = l.err; er.hidden = false; return; }
        api("earlier.request", { appointmentId: id, dates: dates, fromMin: +f.fromMin.value, toMin: +f.toMin.value }).then(function () { close(); toast(l.saved); load(); }).catch(function () { er.textContent = l.err; er.hidden = false; });
      });
    });
  }
  function openTransfer(id) {
    var l = L();
    sheet('<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + l.transferH + '</h2><p class="my-muted bp-small">' + l.transferSub + '</p><form class="my-form" id="trForm" novalidate><label class="bp-field">' + l.transferName + '<input name="name" maxlength="80"></label><label class="bp-field">' + l.transferPhone + '<input name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="20" placeholder="050-0000000"></label><p class="bp-err" hidden></p><button class="bp-btn" type="submit">' + l.transferSend + "</button></form>", function (box, close) {
      var f = box.querySelector("#trForm");
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var er = f.querySelector(".bp-err");
        api("transfer.request", { appointmentId: id, name: f.name.value, phone: f.phone.value }).then(function () { close(); toast(l.transferSent); load(); })
          .catch(function (x) { er.textContent = (l.eTransfer[x.message]) || l.err; er.hidden = false; });
      });
    });
  }

  function viewLooks() {
    var l = L(), photos = S.data.photos || [], ref = S.data.haircut && S.data.haircut.photoId;
    var p4 = P(), flt = S.looksFilter || "all", pair = baPair();
    if (flt === "wish") photos = photos.filter(function (x) { return x.kind === "wish"; });
    else if (flt === "ba") photos = photos.filter(function (x) { return x.kind === "before" || x.kind === "after"; });
    return '<h1 class="my-hello">' + l.looks + '</h1><p class="my-sub">' + l.looksSub + '</p><div class="my-chips" style="margin-top:14px">' + [["all", p4.lkAll], ["wish", p4.lkWish], ["ba", p4.lkBA]].map(function (o) { return '<button type="button" class="my-chip' + (flt === o[0] ? " on" : "") + '" data-lk="' + o[0] + '">' + o[1] + "</button>"; }).join("") + "</div>" +
      (flt !== "wish" && pair ? '<section class="my-sec"><h2>' + p4.baH + "</h2>" + baSlider(pair) + "</section>" : "") +
      (flt === "wish" && !photos.length ? '<p class="my-muted" style="margin-top:14px">' + p4.lkWishEmpty + "</p>" : "") +
      '<div class="my-gal" style="margin-top:18px">' +
      '<label class="my-upload">' + ICON.plus + "<span>" + l.upload + '</span><input type="file" accept="image/*" data-upload></label>' +
      photos.map(function (x) {
        return '<figure class="my-ph"><img data-photo="' + x.id + '" alt="' + esc(x.note || "") + '"><span class="tags">' + (x.favorite ? "<span>★</span>" : "") + (x.shared ? "<span>✂</span>" : "") + (ref === x.id ? "<span>" + l.forNext + "</span>" : "") + (x.kind ? "<span>" + esc(p4.kinds[x.kind] || "") + "</span>" : "") + (x.published ? "<span>🌐</span>" : "") + "</span>" +
          (x.styleName || x.note ? "<figcaption>" + esc(x.styleName || x.note) + "</figcaption>" : "") + '<button type="button" class="open" data-photo-open="' + x.id + '" aria-label="' + esc(x.note || l.looks) + '"></button></figure>';
      }).join("") + '</div><div data-mx="favs"></div>';
  }

  // ───────── Phase 4 — personal experience (hair profile, goals, routine, passport, journey, WRAPPED…) ─────────
  var P4 = {
    he: {
      welcomeH: "ברוך הבא ל־<span class=\"ilc\">il.cutzz</span>", welcomeSub: "מספרה בוטיק ביריחו 12/2, אשקלון. ככה זה עובד:", welcomeSteps: ["בוחרים שירות", "בוחרים יום ושעה פנויים", "מקבלים אישור ותזכורת, ומגיעים"], welcomeSvc: "לשירותים ולמחירים", welcomePrefs: "ספר לנו על השיער שלך (לא חובה)",
      nextCutH: "התספורת הבאה", nextCutBody: "עברו {w} מהתספורת האחרונה שלך. אולי הגיע הזמן להתחדש?", nextCutSoon: "התספורת האחרונה שלך הייתה לפני {w}. לפי הקצב שלך, כדאי לקבוע לקראת {d}.", wk1: "שבוע", wkN: "{n} שבועות", days0: "כמה ימים",
      basis: { history: "לפי הקצב שלך", reminder: "לפי התזכורת שבחרת", default: "כלל אצבע: כל 3 שבועות" }, bookNow: "לקביעת תור",
      qPassport: "הדרכון שלי", qPassportSub: "פרופיל, הישגים וכרטיס", qJourney: "המסע שלי", qJourneySub: "כל התספורות שלך", qWrapped: "WRAPPED", qWrappedSub: "הסיכום האישי שלך",
      nNextcut: "עברו {w} מהתספורת האחרונה. אולי הגיע הזמן להתחדש?", nConsult: "המספרה ענתה לבקשת הייעוץ שלך", nConsultGo: "לתשובה",
      hairH: "פרופיל השיער שלי", hairSub: "עוזר לנו להתאים לך תספורת וטיפוח. אפשר לשנות או למחוק בכל רגע.", hType: "סוג שיער", hTexture: "עובי השיער", hLength: "אורך", hStyles: "סגנונות שאני אוהב", hAddStyle: "הוספת סגנון", hProducts: "מוצרים שאני משתמש בהם", hStyling: "העדפות עיצוב", hSave: "שמירת פרופיל", hClear: "מחיקת הפרופיל", hClearQ: "למחוק את פרופיל השיער?",
      types: { straight: "חלק", wavy: "גלי", curly: "מתולתל", coily: "תלתלים צפופים" }, textures: { fine: "דק", medium: "בינוני", thick: "עבה" }, lengths: { short: "קצר", medium: "בינוני", long: "ארוך" }, none: "—",
      goalsH: "מטרות השיער שלי", goalsSub: "מגדירים מטרה ועוקבים אחרי ההתקדמות. בלי הבטחות: כל שיער שונה.", goalKinds: { grow: "הארכת שיער", new_style: "מעבר לתספורת חדשה", routine: "שיפור שגרת הטיפוח", keep: "שמירה על סגנון קבוע", gradual: "שינוי הדרגתי של המראה", other: "מטרה אחרת" },
      goalAdd: "הוספת מטרה", goalNote: "פרטים (לא חובה)", goalProg: "עדכון התקדמות", goalDone: "הושג ✓", goalUndo: "עדיין בתהליך", goalDel: "מחיקה", goalNone: "עוד אין מטרות.", goalSince: "מאז {d}", progPh: "מה השתנה?",
      routineH: "שגרת הטיפוח שלי", routineSub: "הנחיות כלליות לפי פרופיל השיער שלך. זה לא ייעוץ רפואי, והספר יתאים לך אישית בתור.", routineNeed: "מלא את סוג השיער והאורך בפרופיל כדי לקבל שגרה מותאמת.",
      rWash: "חפיפה", rStyle: "עיצוב", rKeep: "תחזוקה", rProd: "סוגי מוצרים", rTips: "טיפים לבית",
      remH: "תזכורת לתספורת", remSub: "נציג תזכורת כאן ב־MY כשיגיע הזמן לפי הקצב שלך. רק כשאין לך תור קבוע. בלי הודעות נוספות.", remOn: "להציג לי תזכורת", remWeeks: "כל כמה זמן", remAuto: "לפי הקצב שלי", remSave: "שמירה",
      consH: "ייעוץ אישי לפני התור", consSub: "שאל את הספר על תספורת, סגנון או טיפוח. התשובה תגיע מהמספרה ותופיע כאן.", consQ: "השאלה שלך", consStyle: "סגנון מועדף (לא חובה)", consGoals: "המטרות שלך (לא חובה)", consInspo: "תמונת השראה (לא חובה)", consCurrent: "תמונה של השיער היום (לא חובה)", consSend: "שליחת בקשה", consSent: "הבקשה נשלחה ✓",
      consSt: { OPEN: "ממתין לתשובה", ANSWERED: "נענה", CLOSED: "סגור" }, consAns: "תשובת המספרה", consClose: "סגירה", eCons: { question: "נא לכתוב שאלה (לפחות 5 תווים).", limit: "יש כבר 3 בקשות פתוחות. נחכה לתשובה עליהן.", rate_limited: "יותר מדי בקשות. נסו שוב מאוחר יותר." },
      lkAll: "הכל", lkWish: "רשימת משאלות", lkBA: "לפני ואחרי", lkWishEmpty: "עוד אין תספורות ברשימת המשאלות. העלה תמונה וסמן אותה כ״רשימת משאלות״.",
      kind: "סוג תמונה", kinds: { "": "תמונה רגילה", inspo: "השראה", wish: "רשימת משאלות", before: "לפני", after: "אחרי" }, styleName: "שם הסגנון", linkAppt: "שייך לתור", noLink: "בלי שיוך", attachNext: "לצרף לתור הבא", attached: "צורף לתור הבא ✓",
      baH: "לפני ואחרי", baBefore: "לפני", baAfter: "אחרי", baHint: "גררו כדי להשוות", baPrivate: "התמונות פרטיות ונראות רק לך.",
      myRate: "דירוג פרטי", myRated: "דירגת {n}/5 (פרטי)", rateH: "איך הייתה התספורת?", rateSub: "הדירוג פרטי ומיועד רק לך ולספר. הוא לא מתפרסם באתר.", rOverall: "שביעות רצון כללית", rStyle: "התאמה לסגנון שרצית", rNote: "הערות פרטיות", rNext: "מה לשנות בפעם הבאה?", rSave: "שמירה",
      replay: "אותה תספורת שוב",
      ppH: "הדרכון שלי", ppCard: "כרטיס לקוח", ppLevel: { vip: "VIP", club: "חבר מועדון", guest: "לקוח" }, ppVisits: "ביקורים", ppStamps: "חותמות", ppCode: "מספר חבר", ppBenefits: "ההטבות שלך", ppHair: "פרופיל שיער", ppFav: "המועדפים", ppAch: "הישגים", ppGoals: "מטרות", ppEdit: "עריכה", ppEmpty: "עוד לא מולא",
      ach: { first: "ביקור ראשון", five: "5 ביקורים", ten: "10 ביקורים", twentyfive: "25 ביקורים", profile: "פרופיל שיער", goal: "מטרה הושגה", reviewer: "כתבת ביקורת", ambassador: "הבאת חבר", vip: "VIP" },
      jH: "מסע התספורות שלי", jSub: "רק מה שבאמת קרה: תורים שהושלמו, התמונות שלך, הדירוגים והמטרות.", jEmpty: "המסע מתחיל אחרי התספורת הראשונה.", jTrans: "השינוי לאורך הזמן", jGoal: "מטרה חדשה", jGoalDone: "מטרה הושגה",
      wH: "<span class=\"ilc\">il.cutzz</span> WRAPPED", wPeriod: { all: "מאז ומעולם", "6m": "חצי שנה אחרונה" }, wVisits: "ביקורים", wTop: "השירות שהכי אהבת", wGap: "כל {n} ימים בממוצע", wMonths: "חודשים עם תספורת", wRewards: "הטבות שצברת", wRating: "הדירוג הממוצע שלך", wBarber: "הספר שלך", wSince: "איתנו מאז {d}", wEmpty: "אין עדיין ביקורים בתקופה הזו.", wShare: "שיתוף", wSave: "שמירת תמונה", wShareNote: "התמונה לשיתוף לא כוללת שם, טלפון או פרטים אישיים."
    },
    en: {
      welcomeH: "Welcome to <span class=\"ilc\">il.cutzz</span>", welcomeSub: "A boutique barbershop at Yericho 12/2, Ashkelon. Here's how it works:", welcomeSteps: ["Pick a service", "Pick a free day and time", "Get a confirmation and reminder, then come in"], welcomeSvc: "Services & prices", welcomePrefs: "Tell us about your hair (optional)",
      nextCutH: "Your next haircut", nextCutBody: "It's been {w} since your last haircut. Time for a fresh one?", nextCutSoon: "Your last haircut was {w} ago. At your pace, aim for around {d}.", wk1: "a week", wkN: "{n} weeks", days0: "a few days",
      basis: { history: "Based on your pace", reminder: "Based on your reminder", default: "Rule of thumb: every 3 weeks" }, bookNow: "Book now",
      qPassport: "My passport", qPassportSub: "Profile, badges & card", qJourney: "My journey", qJourneySub: "All your haircuts", qWrapped: "WRAPPED", qWrappedSub: "Your personal recap",
      nNextcut: "It's been {w} since your last haircut. Time for a fresh one?", nConsult: "The shop answered your consultation", nConsultGo: "See answer",
      hairH: "My hair profile", hairSub: "Helps us tailor your cut and care. Change or delete it anytime.", hType: "Hair type", hTexture: "Thickness", hLength: "Length", hStyles: "Styles I like", hAddStyle: "Add a style", hProducts: "Products I use", hStyling: "Styling preferences", hSave: "Save profile", hClear: "Delete profile", hClearQ: "Delete your hair profile?",
      types: { straight: "Straight", wavy: "Wavy", curly: "Curly", coily: "Coily" }, textures: { fine: "Fine", medium: "Medium", thick: "Thick" }, lengths: { short: "Short", medium: "Medium", long: "Long" }, none: "—",
      goalsH: "My hair goals", goalsSub: "Set a goal and track progress. No promises — every head of hair is different.", goalKinds: { grow: "Grow it out", new_style: "Switch to a new cut", routine: "Better care routine", keep: "Keep a steady style", gradual: "Gradual change of look", other: "Other goal" },
      goalAdd: "Add goal", goalNote: "Details (optional)", goalProg: "Log progress", goalDone: "Achieved ✓", goalUndo: "Still working on it", goalDel: "Delete", goalNone: "No goals yet.", goalSince: "Since {d}", progPh: "What changed?",
      routineH: "My care routine", routineSub: "General guidance from your hair profile. Not medical advice — your barber tailors it at your visit.", routineNeed: "Fill in hair type and length in your profile for a tailored routine.",
      rWash: "Washing", rStyle: "Styling", rKeep: "Maintenance", rProd: "Product types", rTips: "Home tips",
      remH: "Haircut reminder", remSub: "We'll show a reminder here in MY when it's time, at your pace — only when you have nothing booked. No extra messages.", remOn: "Show me a reminder", remWeeks: "How often", remAuto: "At my pace", remSave: "Save",
      consH: "Personal consultation", consSub: "Ask the barber about a cut, style or care. The answer comes from the shop and appears here.", consQ: "Your question", consStyle: "Preferred style (optional)", consGoals: "Your goals (optional)", consInspo: "Inspiration photo (optional)", consCurrent: "Photo of your hair today (optional)", consSend: "Send request", consSent: "Request sent ✓",
      consSt: { OPEN: "Awaiting answer", ANSWERED: "Answered", CLOSED: "Closed" }, consAns: "The shop's answer", consClose: "Close", eCons: { question: "Please write a question (5+ characters).", limit: "You already have 3 open requests.", rate_limited: "Too many requests. Try later." },
      lkAll: "All", lkWish: "Wishlist", lkBA: "Before & after", lkWishEmpty: "No haircuts on your wishlist yet. Upload a photo and mark it as \"Wishlist\".",
      kind: "Photo type", kinds: { "": "Regular photo", inspo: "Inspiration", wish: "Wishlist", before: "Before", after: "After" }, styleName: "Style name", linkAppt: "Link to visit", noLink: "No link", attachNext: "Attach to next appointment", attached: "Attached to your next appointment ✓",
      baH: "Before & after", baBefore: "Before", baAfter: "After", baHint: "Drag to compare", baPrivate: "These photos are private and visible only to you.",
      myRate: "Private rating", myRated: "You rated {n}/5 (private)", rateH: "How was your haircut?", rateSub: "This rating is private — just for you and your barber. It's never published.", rOverall: "Overall satisfaction", rStyle: "Matched the style you wanted", rNote: "Private notes", rNext: "What to change next time?", rSave: "Save",
      replay: "Same cut again",
      ppH: "My passport", ppCard: "Customer card", ppLevel: { vip: "VIP", club: "Club member", guest: "Customer" }, ppVisits: "Visits", ppStamps: "Stamps", ppCode: "Member no.", ppBenefits: "Your benefits", ppHair: "Hair profile", ppFav: "Favourites", ppAch: "Achievements", ppGoals: "Goals", ppEdit: "Edit", ppEmpty: "Not filled in yet",
      ach: { first: "First visit", five: "5 visits", ten: "10 visits", twentyfive: "25 visits", profile: "Hair profile", goal: "Goal achieved", reviewer: "Left a review", ambassador: "Brought a friend", vip: "VIP" },
      jH: "My haircut journey", jSub: "Only what really happened: completed visits, your photos, ratings and goals.", jEmpty: "Your journey starts after your first haircut.", jTrans: "Your change over time", jGoal: "New goal", jGoalDone: "Goal achieved",
      wH: "<span class=\"ilc\">il.cutzz</span> WRAPPED", wPeriod: { all: "All time", "6m": "Last 6 months" }, wVisits: "Visits", wTop: "Your favourite service", wGap: "Every {n} days on average", wMonths: "Months with a haircut", wRewards: "Rewards earned", wRating: "Your average rating", wBarber: "Your barber", wSince: "With us since {d}", wEmpty: "No visits in this period yet.", wShare: "Share", wSave: "Save image", wShareNote: "The shareable image has no name, phone or personal details."
    }
  };
  function P() { return P4[lang()] || P4.he; }
  function weeksTxt(w) { var p = P(); return w <= 0 ? p.days0 : w === 1 ? p.wk1 : p.wkN.replace("{n}", w); }
  function sheetTitle(t) { return '<h2 style="margin:0 0 4px;font-weight:300;font-size:24px">' + t + "</h2>"; }
  function sel(name, map, cur, withNone) {
    return '<select name="' + name + '">' + (withNone ? '<option value="">' + P().none + "</option>" : "") + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === (cur || "") ? " selected" : "") + ">" + esc(map[k]) + "</option>"; }).join("") + "</select>";
  }

  function welcomeCard() {
    var p = P();
    return '<div class="my-card gold my-welcome"><h3>' + p.welcomeH + '</h3><p class="my-muted">' + p.welcomeSub + '</p><ol class="my-steps">' + p.welcomeSteps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>" +
      '<div class="my-row"><a class="bp-btn sm" href="/book/">' + L().book + '</a><a class="bp-btn ghost sm" href="/#barbershop">' + p.welcomeSvc + '</a><button type="button" class="bp-btn ghost sm" data-tab="cut" data-focus="hairForm">' + p.welcomePrefs + "</button></div>" + locBlock() + "</div>";
  }
  function nextCutCard() {
    var p = P(), n = S.data.nextCut; if (!n) return "";
    var fav = (S.data.favorites || {}).serviceId || (lastRebook() || {}).serviceId;
    var body = n.due ? p.nextCutBody.replace("{w}", weeksTxt(n.weeksSince)) : p.nextCutSoon.replace("{w}", weeksTxt(n.weeksSince)).replace("{d}", dLong(n.dueDate));
    return '<div class="my-card my-nextcut"><p class="my-eyebrow">✂ ' + p.nextCutH + "</p><h3>" + esc(body) + '</h3><p class="my-muted bp-small">' + p.basis[n.basis] + '</p><div class="my-row"><a class="bp-btn sm" href="' + (fav ? bookUrl(fav) : "/book/") + '">' + p.bookNow + "</a></div></div>";
  }
  function p4Quick() {
    var p = P();
    return '<button type="button" class="my-q" data-passport>' + ICON.crown + "<b>" + p.qPassport + "</b><small>" + p.qPassportSub + "</small></button>" +
      '<button type="button" class="my-q" data-journey>' + ICON.img + "<b>" + p.qJourney + "</b><small>" + p.qJourneySub + "</small></button>" +
      ((S.data.visitsTotal || 0) > 0 ? '<button type="button" class="my-q" data-wrapped>' + ICON.repeat + "<b>" + p.qWrapped + "</b><small>" + p.qWrappedSub + "</small></button>" : "");
  }
  function p4Note(x) {
    var p = P();
    if (x.kind === "nextcut") return '<div class="my-note hot"><i aria-hidden="true">✂</i><span>' + esc(p.nNextcut.replace("{w}", weeksTxt(x.weeks))) + '</span><a class="bp-link" href="/book/">' + p.bookNow + "</a></div>";
    if (x.kind === "consult") return '<div class="my-note hot"><i aria-hidden="true">💬</i><span>' + p.nConsult + '</span><button type="button" class="bp-link" data-tab="cut" data-focus="consult">' + p.nConsultGo + "</button></div>";
    return "";
  }

  // ── Cut tab additions ──
  function hairSection() {
    var p = P(), h = S.data.hair || {};
    return '<section class="my-sec"><h2>' + p.hairH + '</h2><p class="my-muted">' + p.hairSub + '</p><form class="my-form two my-card" id="hairForm" style="margin-top:12px" novalidate>' +
      '<label class="bp-field">' + p.hType + sel("type", p.types, h.type, true) + '</label><label class="bp-field">' + p.hTexture + sel("texture", p.textures, h.texture, true) + "</label>" +
      '<label class="bp-field">' + p.hLength + sel("length", p.lengths, h.length, true) + "</label>" +
      '<div class="bp-field full"><span>' + p.hStyles + '</span><div class="my-chips" data-styles>' + (h.styles || []).map(function (s) { return '<span class="my-chip on" data-style-chip="' + esc(s) + '">' + esc(s) + ' <button type="button" class="bp-link" data-style-del="' + esc(s) + '" aria-label="✕ ' + esc(s) + '">✕</button></span>'; }).join("") + "</div>" +
      '<div class="my-row" style="margin-top:6px"><input name="newStyle" maxlength="40" placeholder="' + esc(p.hAddStyle) + '" style="flex:1"><a class="bp-link" href="/style/">/style</a></div></div>' +
      '<label class="bp-field full">' + p.hProducts + '<input name="products" maxlength="200" value="' + esc(h.products || "") + '"></label>' +
      '<label class="bp-field full">' + p.hStyling + '<input name="styling" maxlength="200" value="' + esc(h.styling || "") + '"></label>' +
      '<div class="my-row full"><button class="bp-btn sm" type="submit">' + p.hSave + '</button><button type="button" class="bp-btn ghost sm bp-danger" data-hair-clear>' + p.hClear + "</button></div></form></section>";
  }
  function goalsSection() {
    var p = P(), g = S.data.goals || [];
    return '<section class="my-sec" id="goals"><h2>' + p.goalsH + '</h2><p class="my-muted">' + p.goalsSub + '</p><div class="my-card">' +
      (g.length ? g.map(function (x) {
        var last = x.progress && x.progress.length ? x.progress[x.progress.length - 1] : null;
        return '<div class="my-appt"><b>' + (x.done ? "✓ " : "") + esc(p.goalKinds[x.kind] || x.kind) + '</b><div class="my-appt-act">' + (x.done ? "" : '<button type="button" class="my-chip" data-goal-prog="' + x.id + '">' + p.goalProg + "</button>") +
          '<button type="button" class="my-chip" data-goal-done="' + x.id + '" data-v="' + (x.done ? "0" : "1") + '">' + (x.done ? p.goalUndo : p.goalDone) + '</button><button type="button" class="my-chip danger" data-goal-del="' + x.id + '">' + p.goalDel + "</button></div>" +
          '<p class="my-muted">' + (x.note ? esc(x.note) + " · " : "") + esc(p.goalSince.replace("{d}", dShort(x.createdAt))) + (last ? "<br>↳ " + esc(dShort(last.date)) + ": " + esc(last.note) : "") + "</p></div>";
      }).join("") : '<p class="my-muted">' + p.goalNone + "</p>") +
      '<form class="my-form two" id="goalForm" style="margin-top:12px" novalidate><label class="bp-field">' + p.goalAdd + sel("kind", p.goalKinds, "grow", false) + '</label><label class="bp-field">' + p.goalNote + '<input name="note" maxlength="200"></label><button class="bp-btn full sm" type="submit">' + p.goalAdd + "</button></form></div></section>";
  }
  function routineSection() {
    var p = P(), h = S.data.hair || {}, he = lang() === "he", cut = S.data.haircut || {};
    if (!h.type || !h.length) return '<section class="my-sec"><h2>' + p.routineH + '</h2><div class="my-card"><p class="my-muted">' + p.routineNeed + "</p></div></section>";
    var R = he ? {
      wash: { straight: "חפיפה כל יום־יומיים בשמפו עדין; בשיער דק מעט מרכך רק בקצוות.", wavy: "2–3 חפיפות בשבוע ומרכך אחרי כל חפיפה כדי לשמור על הגלים.", curly: "1–2 חפיפות בשבוע, מרכך בכל חפיפה, וייבוש בלחיצות עם מגבת ולא בשפשוף.", coily: "חפיפה פעם בשבוע בערך, הרבה לחות ומרכך, ובלי מים חמים מדי." },
      style: { short: "כמות קטנה (גודל אפונה) של קליי או וקס מט, על שיער יבש־לח.", medium: "קרם עיצוב או קליי; ייבוש קצר בפן לכיוון הרצוי מוסיף נפח.", long: "קרם לחות או שמן קל; לסרק כשהשיער לח ולתת לו להתייבש בצורה טבעית." },
      prod: { straight: "קליי מט, פודרה לנפח, שמפו עדין.", wavy: "ספריי מלח, קרם עיצוב, מרכך.", curly: "קרם תלתלים או לחות, מרכך ללא שטיפה.", coily: "שמן או חמאה לשיער, מרכך ללא שטיפה, מסרק רחב." },
      tips: ["לשטוף מוצרי עיצוב בסוף היום", "לא לחפוף במים חמים מדי", "להתחיל תמיד בכמות קטנה של מוצר", "לא לקצר לבד את הצדדים בין התורים"]
    } : {
      wash: { straight: "Wash every day or two with a gentle shampoo; on fine hair, condition only the ends.", wavy: "Wash 2–3 times a week and condition every time to keep the waves.", curly: "Wash 1–2 times a week, condition every time, and blot with a towel instead of rubbing.", coily: "Wash about once a week, lots of moisture and conditioner, not too hot." },
      style: { short: "A pea-sized amount of matte clay or wax on towel-dry hair.", medium: "Styling cream or clay; a quick blow-dry in the direction you want adds volume.", long: "Moisturising cream or light oil; comb while damp and let it air-dry." },
      prod: { straight: "Matte clay, volume powder, gentle shampoo.", wavy: "Sea-salt spray, styling cream, conditioner.", curly: "Curl or moisture cream, leave-in conditioner.", coily: "Hair oil or butter, leave-in conditioner, wide-tooth comb." },
      tips: ["Rinse styling products out at the end of the day", "Don't wash with very hot water", "Always start with a small amount of product", "Don't trim the sides yourself between visits"]
    };
    var keep = cut.fade ? (he ? "יש לך פייד: רענון כל 2–3 שבועות שומר על מעבר חד." : "You have a fade: a refresh every 2–3 weeks keeps it sharp.")
      : S.data.nextCut ? (he ? "לפי הקצב שלך: תספורת בערך כל " + S.data.nextCut.gapDays + " ימים." : "At your pace: a haircut about every " + S.data.nextCut.gapDays + " days.")
      : (he ? "רוב התספורות נראות הכי טוב עם רענון כל 3–5 שבועות." : "Most cuts look best with a refresh every 3–5 weeks.");
    var prod = R.prod[h.type] + (cut.beard ? (he ? " לזקן: שמן זקן ומסרק." : " For the beard: beard oil and a comb.") : "");
    var row = function (t, v) { return "<dt>" + t + "</dt><dd>" + esc(v) + "</dd>"; };
    return '<section class="my-sec"><h2>' + p.routineH + '</h2><p class="my-muted">' + p.routineSub + '</p><div class="my-card"><dl class="arr-dl my-routine">' + row(p.rWash, R.wash[h.type]) + row(p.rStyle, R.style[h.length]) + row(p.rKeep, keep) + row(p.rProd, prod) +
      "<dt>" + p.rTips + '</dt><dd><ul class="my-benefits">' + R.tips.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></dd></dl></div></section>";
  }
  function reminderSection() {
    var p = P(), r = S.data.reminder || {}, w = [2, 3, 4, 5, 6, 8];
    return '<section class="my-sec"><h2>' + p.remH + '</h2><p class="my-muted">' + p.remSub + '</p><form class="my-form two my-card" id="remForm" style="margin-top:12px" novalidate>' +
      '<label class="my-toggle full">' + p.remOn + '<input type="checkbox" name="enabled"' + (r.enabled ? " checked" : "") + "></label>" +
      '<label class="bp-field full">' + p.remWeeks + '<select name="weeks"><option value="">' + p.remAuto + "</option>" + w.map(function (n) { return '<option value="' + n + '"' + (r.weeks === n ? " selected" : "") + ">" + esc(weeksTxt(n)) + "</option>"; }).join("") + "</select></label>" +
      '<button class="bp-btn full sm" type="submit">' + p.remSave + "</button></form></section>";
  }
  function consultSection() {
    var p = P(), list = S.data.consultations || [];
    return '<section class="my-sec" id="consult"><h2>' + p.consH + '</h2><p class="my-muted">' + p.consSub + "</p>" +
      (list.length ? '<div class="my-card" style="margin-top:12px">' + list.map(function (c) {
        return '<div class="my-appt"><b>' + esc(c.question.length > 70 ? c.question.slice(0, 70) + "…" : c.question) + '</b><div class="my-appt-act"><span class="my-live ' + (c.status === "ANSWERED" ? "ready" : c.status === "OPEN" ? "delay" : "cancelled") + '">' + p.consSt[c.status] + "</span>" + (c.status !== "CLOSED" ? '<button type="button" class="my-chip" data-consult-close="' + c.id + '">' + p.consClose + "</button>" : "") + "</div>" +
          '<p class="my-muted">' + esc(dShort(c.createdAt)) + (c.preferredStyle ? " · " + esc(c.preferredStyle) : "") + "</p>" + (c.answer ? '<div class="my-answer"><p class="my-eyebrow">' + p.consAns + (c.answeredAt ? " · " + esc(dShort(c.answeredAt)) : "") + "</p><p>" + esc(c.answer) + "</p></div>" : "") + "</div>";
      }).join("") + "</div>" : "") +
      '<form class="my-form two my-card" id="consultForm" style="margin-top:12px" novalidate><label class="bp-field full">' + p.consQ + '<textarea name="question" maxlength="1000" required></textarea></label>' +
      '<label class="bp-field">' + p.consStyle + '<input name="preferredStyle" maxlength="80"></label><label class="bp-field">' + p.consGoals + '<input name="goals" maxlength="300"></label>' +
      '<label class="bp-field">' + p.consInspo + '<input type="file" name="inspo" accept="image/*"></label><label class="bp-field">' + p.consCurrent + '<input type="file" name="current" accept="image/*"></label>' +
      '<p class="bp-err full" role="alert" hidden></p><button class="bp-btn full" type="submit">' + p.consSend + "</button></form></section>";
  }

  // ── Looks tab: wishlist + before & after ──
  function baPair() {
    var ph = S.data.photos || [], after = ph.filter(function (x) { return x.kind === "after"; }), before = ph.filter(function (x) { return x.kind === "before"; });
    if (!after.length || !before.length) return null;
    for (var i = 0; i < after.length; i++) { if (!after[i].appointmentId) continue; var b = before.filter(function (x) { return x.appointmentId === after[i].appointmentId; })[0]; if (b) return [b, after[i]]; }
    return [before[0], after[0]]; // newest of each
  }
  function baSlider(pair) {
    var p = P();
    return '<div class="my-ba" data-ba style="--ba:50%"><img data-photo="' + pair[0].id + '" alt="' + esc(p.baBefore) + '"><div class="my-ba-top"><img data-photo="' + pair[1].id + '" alt="' + esc(p.baAfter) + '"></div>' +
      '<span class="my-ba-l">' + p.baBefore + '</span><span class="my-ba-r">' + p.baAfter + '</span><input type="range" min="0" max="100" value="50" aria-label="' + esc(p.baHint) + '" data-ba-range></div><p class="my-muted bp-small">' + p.baHint + " · " + p.baPrivate + "</p>";
  }

  // ── Sheets ──
  function openRateHaircut(id) {
    var p = P(), a = (S.data.history || []).filter(function (x) { return x.id === id; })[0]; if (!a) return;
    var starsF = function (name) { var h = '<div class="my-starpick" role="radiogroup">'; for (var i = 1; i <= 5; i++) h += '<label><input type="radio" name="' + name + '" value="' + i + '"><span aria-hidden="true">★</span><b class="sr-only">' + i + "</b></label>"; return h + "</div>"; };
    sheet(sheetTitle(p.rateH) + '<p class="my-muted bp-small">' + esc(svcName(a.service)) + " · " + esc(dShort(a.date)) + "<br>" + p.rateSub + '</p><form class="my-form" id="hrForm" novalidate><fieldset style="border:0;padding:0;margin:0"><legend class="bp-field">' + p.rOverall + "</legend>" + starsF("overall") + '</fieldset><fieldset style="border:0;padding:0;margin:0"><legend class="bp-field">' + p.rStyle + "</legend>" + starsF("style") + "</fieldset>" +
      '<label class="bp-field">' + p.rNote + '<textarea name="note" maxlength="500"></textarea></label><label class="bp-field">' + p.rNext + '<input name="next" maxlength="300"></label><p class="bp-err" hidden></p><button class="bp-btn" type="submit">' + p.rSave + "</button></form>", function (box, close) {
      var f = box.querySelector("#hrForm");
      f.addEventListener("submit", function (e) {
        e.preventDefault(); var o = f.querySelector("[name=overall]:checked"), s = f.querySelector("[name=style]:checked"), er = f.querySelector(".bp-err");
        if (!o) { er.textContent = L().err; er.hidden = false; return; }
        api("rating.save", { appointmentId: id, overall: +o.value, style: s ? +s.value : null, note: f.note.value, next: f.next.value }).then(function () { close(); toast(L().saved); load(); }).catch(function () { er.textContent = L().err; er.hidden = false; });
      });
    });
  }
  function customerCard() {
    var p = P(), d = S.data, lvl = d.vip && d.vip.member ? "vip" : d.club ? "club" : "guest";
    return '<div class="my-ccard ' + lvl + '"><div class="my-ccard-top"><span class="ilc">il.cutzz</span><span class="my-ccard-lvl">' + p.ppLevel[lvl] + '</span></div><p class="my-ccard-name">' + esc(d.name) + "</p>" +
      '<div class="my-ccard-stats"><div><b>' + (d.visitsTotal || 0) + "</b><span>" + p.ppVisits + "</span></div>" + (d.club ? "<div><b>" + d.club.inCard + "/" + d.club.required + "</b><span>" + p.ppStamps + "</span></div>" : "") + '<div><b dir="ltr">' + esc(d.memberCode || "") + "</b><span>" + p.ppCode + "</span></div></div></div>";
  }
  function openPassport() {
    var p = P(), d = S.data, h = d.hair || {}, fv = d.favorites || {}, ach = d.achievements || [];
    var hairRows = [[p.hType, h.type && p.types[h.type]], [p.hTexture, h.texture && p.textures[h.texture]], [p.hLength, h.length && p.lengths[h.length]], [p.hStyles, (h.styles || []).join(", ")], [L().style, (d.haircut || {}).style], [L().fade, (d.haircut || {}).fade]].filter(function (r) { return r[1]; });
    var favSvc = fv.serviceId && svcById(fv.serviceId);
    var benefits = d.vip && d.vip.member && d.vip.benefits && d.vip.benefits.length ? d.vip.benefits : [];
    sheet(sheetTitle(p.ppH) + customerCard() +
      (benefits.length ? '<h3 class="my-eyebrow" style="margin-top:16px">' + p.ppBenefits + '</h3><ul class="my-benefits">' + benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" : "") +
      '<h3 class="my-eyebrow" style="margin-top:16px">' + p.ppAch + '</h3><div class="my-badges">' + ach.map(function (a) { return '<span class="my-badge' + (a.earned ? " on" : "") + '">' + (a.earned ? "✦ " : "") + esc(p.ach[a.id] || a.id) + "</span>"; }).join("") + "</div>" +
      '<h3 class="my-eyebrow" style="margin-top:16px">' + p.ppHair + "</h3>" + (hairRows.length ? '<dl class="arr-dl">' + hairRows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + esc(r[1]) + "</dd>"; }).join("") + "</dl>" : '<p class="my-muted">' + p.ppEmpty + "</p>") +
      (favSvc ? '<h3 class="my-eyebrow" style="margin-top:16px">' + p.ppFav + "</h3><p>" + esc(svcName(favSvc)) + "</p>" : "") +
      ((d.goals || []).length ? '<h3 class="my-eyebrow" style="margin-top:16px">' + p.ppGoals + '</h3><ul class="my-benefits">' + d.goals.map(function (g) { return "<li>" + (g.done ? "✓ " : "") + esc(p.goalKinds[g.kind] || g.kind) + "</li>"; }).join("") + "</ul>" : "") +
      '<div class="my-row" style="margin-top:14px"><button type="button" class="bp-btn ghost sm" data-tab="cut" data-x>' + p.ppEdit + "</button></div>", function (box) { box.addEventListener("click", function (e) { if (e.target.closest("[data-tab]")) go("cut", "hairForm"); }); });
  }
  function openJourney() {
    var p = P();
    sheet(sheetTitle(p.jH) + '<p class="my-muted bp-small">' + p.jSub + '</p><div data-j><div class="my-skel"></div></div>', function (box) {
      api("journey").then(function (j) {
        var items = [];
        j.visits.forEach(function (v) { items.push({ d: v.date, h: '<b>' + esc(svcName(v.service)) + "</b>" + (v.staff ? ' <span class="my-muted">· ' + esc(v.staff) + "</span>" : "") + (v.rating ? ' <span class="my-stars">' + "★★★★★".slice(0, v.rating) + "</span>" : "") + (v.next ? '<br><small class="my-muted">↳ ' + esc(v.next) + "</small>" : "") + (v.photos.length ? '<div class="my-jph">' + v.photos.map(function (x) { return '<img data-photo="' + x.id + '" alt="' + esc(x.styleName || x.kind || "") + '">'; }).join("") + "</div>" : "") }); });
        j.goals.forEach(function (g) { items.push({ d: g.createdAt, h: "🎯 " + p.jGoal + ": " + esc(p.goalKinds[g.kind] || g.kind) + (g.done ? " · " + p.jGoalDone : "") }); });
        items.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
        var trans = j.photos.length >= 2 ? '<h3 class="my-eyebrow" style="margin-top:6px">' + p.jTrans + '</h3><div class="my-jph wide">' + j.photos.map(function (x) { return '<figure><img data-photo="' + x.id + '" alt=""><figcaption>' + esc(dShort(x.date)) + " · " + esc(p.kinds[x.kind] || "") + "</figcaption></figure>"; }).join("") + "</div>" : "";
        box.querySelector("[data-j]").innerHTML = trans + (items.length ? '<ol class="my-timeline">' + items.map(function (x) { return '<li><time>' + esc(dShort(x.d)) + "</time><div>" + x.h + "</div></li>"; }).join("") + "</ol>" : '<p class="my-muted">' + p.jEmpty + "</p>");
        hydrateIn(box);
      }).catch(function () { box.querySelector("[data-j]").innerHTML = '<p class="bp-err">' + L().err + "</p>"; });
    });
  }
  function openWrapped(period) {
    var p = P(), y = new Date().getFullYear();
    sheet(sheetTitle(p.wH) + '<div class="my-chips" data-wp></div><div data-w><div class="my-skel"></div></div>', function (box) {
      function show(per) {
        box.querySelector("[data-w]").innerHTML = '<div class="my-skel"></div>';
        api("wrapped", { period: per }).then(function (w) {
          var opts = w.years.slice().reverse().map(String).concat(["6m", "all"]);
          if (opts.indexOf(String(y)) < 0) opts.unshift(String(y));
          box.querySelector("[data-wp]").innerHTML = opts.map(function (o) { return '<button type="button" class="my-chip' + (o === w.period ? " on" : "") + '" data-wper="' + o + '">' + esc(p.wPeriod[o] || o) + "</button>"; }).join("");
          if (!w.visits) { box.querySelector("[data-w]").innerHTML = '<p class="my-muted" style="margin-top:12px">' + p.wEmpty + "</p>"; return; }
          var stat = function (big, small) { return '<div class="my-wstat"><b>' + big + "</b><span>" + small + "</span></div>"; };
          var lines = [stat(w.visits, p.wVisits)];
          if (w.topService) lines.push(stat(esc(svcName(w.topService)), p.wTop + " · " + w.topService.count + "×"));
          if (w.avgGapDays) lines.push(stat(w.avgGapDays, esc(p.wGap.replace("{n}", w.avgGapDays))));
          lines.push(stat(w.months, p.wMonths));
          if (w.rewards) lines.push(stat(w.rewards, p.wRewards));
          if (w.avgRating) lines.push(stat(w.avgRating + "★", p.wRating));
          if (w.topBarber) lines.push(stat(esc(w.topBarber), p.wBarber));
          box.querySelector("[data-w]").innerHTML = '<div class="my-wrapped"><p class="my-eyebrow">' + esc(p.wPeriod[w.period] || w.period) + '</p><div class="my-wgrid">' + lines.join("") + "</div>" + (w.firstVisit ? '<p class="my-muted bp-small">' + esc(p.wSince.replace("{d}", dLong(w.firstVisit))) + "</p>" : "") + "</div>" +
            '<div class="my-row"><button type="button" class="bp-btn sm" data-wshare>' + (navigator.share ? p.wShare : p.wSave) + '</button></div><p class="my-muted bp-small">' + p.wShareNote + "</p>";
          box.querySelector("[data-wshare]").addEventListener("click", function () { shareWrapped(w); });
        }).catch(function () { box.querySelector("[data-w]").innerHTML = '<p class="bp-err">' + L().err + "</p>"; });
      }
      box.addEventListener("click", function (e) { var b = e.target.closest("[data-wper]"); if (b) show(b.dataset.wper); });
      show(period || String(y));
    });
  }
  // Privacy-safe share image: brand + numbers only (no name / phone / photos).
  function shareWrapped(w) {
    var p = P(), c = document.createElement("canvas"); c.width = 1080; c.height = 1350;
    var x = c.getContext("2d"), rtl = lang() === "he";
    var g = x.createLinearGradient(0, 0, 0, 1350); g.addColorStop(0, "#16181b"); g.addColorStop(1, "#050506"); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
    x.strokeStyle = "rgba(200,205,212,.55)"; x.lineWidth = 3; x.strokeRect(48, 48, 984, 1254);
    x.textAlign = "center"; x.fillStyle = "#e9d8bd"; x.font = "300 96px Georgia, serif"; x.fillText("il.cutzz", 540, 220);
    x.fillStyle = "#C8CDD4"; x.font = "500 40px sans-serif"; x.fillText("WRAPPED · " + (p.wPeriod[w.period] || w.period), 540, 300);
    var rows = [[String(w.visits), p.wVisits]];
    if (w.topService) rows.push([svcName(w.topService), p.wTop]);
    if (w.avgGapDays) rows.push([String(w.avgGapDays), p.wGap.replace("{n}", w.avgGapDays)]);
    rows.push([String(w.months), p.wMonths]);
    if (w.rewards) rows.push([String(w.rewards), p.wRewards]);
    var y0 = 440; x.direction = rtl ? "rtl" : "ltr";
    rows.slice(0, 5).forEach(function (r, i) { var yy = y0 + i * 165; x.fillStyle = "#f3eadb"; x.font = (r[0].length > 12 ? "300 58px" : "300 92px") + " Georgia, serif"; x.fillText(r[0], 540, yy); x.fillStyle = "rgba(233,216,189,.7)"; x.font = "400 34px sans-serif"; x.fillText(r[1], 540, yy + 52); });
    x.fillStyle = "rgba(200,205,212,.8)"; x.font = "400 30px sans-serif"; x.fillText("יריחו 12/2, אשקלון · @il.cutzz", 540, 1250);
    c.toBlob(function (blob) {
      if (!blob) return;
      var file = typeof File === "function" ? new File([blob], "ilcutzz-wrapped.png", { type: "image/png" }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: "il.cutzz WRAPPED" }).catch(function () { /* cancelled */ }); return; }
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "ilcutzz-wrapped.png"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }, "image/png");
  }
  function hydrateIn(scope) {
    [].slice.call(scope.querySelectorAll("img[data-photo]")).forEach(function (img) { if (img.src) return; photoUrl(img.dataset.photo).then(function (u) { img.src = u; }).catch(function () { /* ignore */ }); });
  }
  function readFile(inp) { return inp && inp.files && inp.files[0] ? resizeImage(inp.files[0]) : Promise.resolve(null); }

  // ───────── Phase 5 — loyalty (points, levels, offers, drops, challenges, rewards shop, membership, birthday) ─────────
  var P5 = {
    he: {
      lvlH: "הרמה שלי", lvlNone: "עוד לא הגעת לרמה הראשונה", lvlNext: "עוד {n} ביקורים ל־{l}", lvlTop: "הגעת לרמה הגבוהה ביותר ✦", lvlBen: "ההטבות ברמה שלך", lvlVisits: "{n} ביקורים",
      ptsH: "הנקודות שלי", ptsBal: "נקודות", ptsEarned: "נצברו", ptsRedeemed: "מומשו", ptsPer: "כל ביקור שהושלם = {n} נקודות", ptsHist: "היסטוריה", ptsNoHist: "עוד אין תנועות.", rs: { visit: "ביקור", redeem: "מימוש", adjust: "עדכון מהמספרה" }, ptsNext: "עוד {n} נקודות ל־{t}",
      shopH: "il.cutzz REWARDS", shopSub: "ממירים נקודות להטבות שהמספרה אישרה. ההטבה תופיע ברשימת ההטבות שלך ותמומש במספרה.", shopCost: "{n} נק׳", shopLeft: "נשארו {n}", shopOut: "אזל", shopGo: "המרה", shopQ: "להמיר {n} נקודות ל״{t}״?", shopOk: "ההטבה נוספה להטבות שלך ✓",
      offH: "הצעות בשבילך", dropH: "il.cutzz DROPS", offUntil: "בתוקף עד {d}", offFrom: "מ־{d}", offLeft: "נשארו {n}", offOut: "אזל", offClaim: "לקבלת ההטבה", offClaimed: "התקבלה ✓", offBook: "לקביעת תור", offOk: "ההטבה נוספה להטבות שלך ✓",
      chH: "il.cutzz CHALLENGES", chM: { visits: "ביקורים", reviews: "ביקורות", referrals: "חברים שהגיעו" }, chReward: "פרס: {r}", chDone: "הושלם ✓", chSoon: "מתחיל ב־{d}", chUntil: "עד {d}",
      memH: "המנוי שלי", memLeft: "נשארו לך {n} מתוך {t} תספורות החודש", memSince: "מנוי מאז {d}", memUntil: "עד {d}", plansH: "מנויים חודשיים", plansSub: "להצטרפות פונים למספרה. אין חיוב אונליין.", planPer: "{n} תספורות בחודש", planMonths: "ל־{n} חודשים", perMonth: "₪{n} לחודש",
      bdH: "יום ההולדת שלי", bdSub: "לא חובה. אם תוסיף, נאחל לך מזל טוב{b}.", bdBen: " ונכין לך הטבה", bdSave: "שמירה", bdDel: "הסרה", bdHappy: "מזל טוב! 🎂 כל צוות il.cutzz מאחל לך יום הולדת שמח", bdNear: "יום ההולדת שלך מתקרב 🎂", bdGift: "ההטבה שלך: {b}. היא מחכה ברשימת ההטבות.",
      comeback: "התגעגענו! מי שלא ביקר {n} ימים מקבל הטבת חזרה ברשימת ההטבות.",
      eOff: { not_eligible: "ההטבה הזו לא זמינה לרמה שלך.", already: "כבר קיבלת את ההטבה הזו.", sold_out: "ההטבה אזלה.", not_found: "ההטבה כבר לא זמינה.", points: "אין מספיק נקודות." }
    },
    en: {
      lvlH: "My level", lvlNone: "You haven't reached the first level yet", lvlNext: "{n} more visits to {l}", lvlTop: "You're at the top level ✦", lvlBen: "Your level benefits", lvlVisits: "{n} visits",
      ptsH: "My points", ptsBal: "points", ptsEarned: "Earned", ptsRedeemed: "Redeemed", ptsPer: "Each completed visit = {n} points", ptsHist: "History", ptsNoHist: "No activity yet.", rs: { visit: "Visit", redeem: "Redeemed", adjust: "Shop adjustment" }, ptsNext: "{n} more points to {t}",
      shopH: "il.cutzz REWARDS", shopSub: "Turn points into rewards the shop approved. They appear in your rewards and are used at the shop.", shopCost: "{n} pts", shopLeft: "{n} left", shopOut: "Out", shopGo: "Redeem", shopQ: "Redeem {n} points for \"{t}\"?", shopOk: "Added to your rewards ✓",
      offH: "Offers for you", dropH: "il.cutzz DROPS", offUntil: "Valid until {d}", offFrom: "From {d}", offLeft: "{n} left", offOut: "Sold out", offClaim: "Get it", offClaimed: "Claimed ✓", offBook: "Book", offOk: "Added to your rewards ✓",
      chH: "il.cutzz CHALLENGES", chM: { visits: "visits", reviews: "reviews", referrals: "friends who came" }, chReward: "Reward: {r}", chDone: "Completed ✓", chSoon: "Starts {d}", chUntil: "Until {d}",
      memH: "My membership", memLeft: "{n} of {t} haircuts left this month", memSince: "Member since {d}", memUntil: "until {d}", plansH: "Monthly memberships", plansSub: "Ask at the shop to join. No online billing.", planPer: "{n} haircuts a month", planMonths: "for {n} months", perMonth: "₪{n}/month",
      bdH: "My birthday", bdSub: "Optional. If you add it, we'll wish you a happy birthday{b}.", bdBen: " with a treat", bdSave: "Save", bdDel: "Remove", bdHappy: "Happy birthday! 🎂 The whole il.cutzz team wishes you a great day", bdNear: "Your birthday is coming up 🎂", bdGift: "Your treat: {b}. It's waiting in your rewards.",
      comeback: "We missed you! After {n} days away you get a comeback reward in your rewards list.",
      eOff: { not_eligible: "This offer isn't available for your level.", already: "You already claimed this.", sold_out: "Sold out.", not_found: "No longer available.", points: "Not enough points." }
    }
  };
  function Q() { return P5[lang()] || P5.he; }
  var LVL = { silver: "SILVER", gold: "GOLD", black: "BLACK" };
  function loyaltySections() {
    var q = Q(), y = S.data.loyalty; if (!y) return "";
    var h = "";
    if (y.level) {
      var lv = y.level, cur = lv.current ? LVL[lv.current.key] : null, pct = lv.next ? Math.round(100 * lv.visits / lv.next.minVisits) : 100;
      h += '<section class="my-sec"><h2>' + q.lvlH + '</h2><div class="my-card my-level ' + (lv.current ? lv.current.key : "none") + '"><div class="my-level-top"><b>' + (cur || "—") + '</b><span class="my-muted">' + esc(q.lvlVisits.replace("{n}", lv.visits)) + "</span></div>" +
        '<div class="my-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div><p class="my-muted bp-small">' + (lv.next ? esc(q.lvlNext.replace("{n}", lv.next.remaining).replace("{l}", LVL[lv.next.key])) : q.lvlTop) + (lv.current ? "" : " · " + q.lvlNone) + "</p>" +
        '<div class="my-tiers">' + lv.tiers.map(function (t) { return '<span class="my-badge' + (lv.visits >= t.minVisits ? " on" : "") + '">' + LVL[t.key] + " · " + t.minVisits + "</span>"; }).join("") + "</div>" +
        (lv.benefits && lv.benefits.length ? '<h3 class="my-eyebrow" style="margin-top:12px">' + q.lvlBen + '</h3><ul class="my-benefits">' + lv.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" : "") + "</div></section>";
    }
    if (y.membership) {
      var m = y.membership;
      h += '<section class="my-sec"><h2>' + q.memH + '</h2><div class="my-card gold"><h3>' + esc(m.plan.name) + '</h3><p class="my-big-line">' + esc(q.memLeft.replace("{n}", m.remaining).replace("{t}", m.plan.haircutsPerMonth)) + '</p><p class="my-muted bp-small">' + esc(q.memSince.replace("{d}", dShort(m.since))) + (m.until ? " · " + esc(q.memUntil.replace("{d}", dShort(m.until))) : "") + "</p>" +
        (m.plan.benefits.length ? '<ul class="my-benefits">' + m.plan.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" : "") + "</div></section>";
    }
    if (y.points) {
      var p = y.points, next = (y.shop || []).filter(function (i) { return i.cost > p.balance; })[0];
      h += '<section class="my-sec"><h2>' + q.ptsH + '</h2><div class="my-card"><div class="my-stats"><div><b>' + p.balance + "</b><span>" + q.ptsBal + "</span></div><div><b>" + p.earned + "</b><span>" + q.ptsEarned + "</span></div><div><b>" + p.redeemed + "</b><span>" + q.ptsRedeemed + "</span></div></div>" +
        '<p class="my-muted bp-small" style="margin-top:10px">' + esc(q.ptsPer.replace("{n}", p.perVisit)) + (next ? " · " + esc(q.ptsNext.replace("{n}", next.cost - p.balance).replace("{t}", next.title)) : "") + "</p>" +
        '<details class="my-details"><summary>' + q.ptsHist + "</summary>" + (p.history.length ? '<ul class="my-ledger">' + p.history.map(function (x) { return "<li><span>" + esc(q.rs[x.reason] || x.reason) + (x.label && x.reason !== "visit" ? " · " + esc(x.label) : "") + ' <small class="my-muted">' + esc(dShort(x.date)) + '</small></span><b class="' + (x.delta > 0 ? "plus" : "minus") + '" dir="ltr">' + (x.delta > 0 ? "+" : "") + x.delta + "</b></li>"; }).join("") + "</ul>" : '<p class="my-muted">' + q.ptsNoHist + "</p>") + "</details></div></section>";
      if (y.shop && y.shop.length) h += '<section class="my-sec"><h2>' + q.shopH + '</h2><p class="my-muted">' + q.shopSub + '</p><div class="my-grid">' + y.shop.map(function (i) {
        var out = i.stock != null && i.stock <= 0;
        return '<div class="my-card my-shop"><h3>' + esc(i.title) + "</h3>" + (i.description ? '<p class="my-muted">' + esc(i.description) + "</p>" : "") + '<div class="my-row"><b class="my-cost">' + esc(q.shopCost.replace("{n}", i.cost)) + "</b>" + (i.stock != null ? '<span class="my-muted bp-small">' + (out ? q.shopOut : esc(q.shopLeft.replace("{n}", i.stock))) + "</span>" : "") +
          '<button type="button" class="bp-btn sm" data-shop="' + i.id + '" data-cost="' + i.cost + '" data-title="' + esc(i.title) + '"' + (i.affordable ? "" : " disabled") + ">" + q.shopGo + "</button></div></div>";
      }).join("") + "</div></section>";
    }
    var offerCard = function (o) {
      var out = o.remaining === 0 && !o.claimed;
      return '<div class="my-card my-offer' + (o.kind === "drop" ? " drop" : "") + '"><h3>' + esc(o.title) + "</h3>" + (o.description ? '<p class="my-muted">' + esc(o.description) + "</p>" : "") +
        '<p class="my-muted bp-small">' + [o.startsAt && o.startsAt > today() ? esc(q.offFrom.replace("{d}", dShort(o.startsAt))) : "", o.endsAt ? esc(q.offUntil.replace("{d}", dShort(o.endsAt))) : "", o.remaining != null ? (out ? q.offOut : esc(q.offLeft.replace("{n}", o.remaining))) : "", o.conditions ? esc(o.conditions) : ""].filter(Boolean).join(" · ") + "</p>" +
        '<div class="my-row">' + (o.claimed ? '<span class="my-st on">' + q.offClaimed + "</span>" : '<button type="button" class="bp-btn sm" data-claim="' + o.id + '"' + (out ? " disabled" : "") + ">" + q.offClaim + "</button>") + (o.serviceId ? '<a class="bp-btn ghost sm" href="' + bookUrl(o.serviceId) + '">' + q.offBook + "</a>" : "") + "</div></div>";
    };
    if (y.offers && y.offers.length) h += '<section class="my-sec"><h2>' + q.offH + '</h2><div class="my-grid">' + y.offers.map(offerCard).join("") + "</div></section>";
    if (y.drops && y.drops.length) h += '<section class="my-sec"><h2>' + q.dropH + '</h2><div class="my-grid">' + y.drops.map(offerCard).join("") + "</div></section>";
    if (y.challenges && y.challenges.length) h += '<section class="my-sec"><h2>' + q.chH + '</h2><div class="my-grid">' + y.challenges.map(function (c) {
      var pct = Math.round(100 * c.progress / c.target), done = c.progress >= c.target;
      return '<div class="my-card my-chal"><h3>' + esc(c.title) + "</h3>" + (c.description ? '<p class="my-muted">' + esc(c.description) + "</p>" : "") +
        '<div class="my-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + c.target + '" aria-valuenow="' + c.progress + '"><i style="width:' + pct + '%"></i></div><p class="bp-small"><b>' + c.progress + "/" + c.target + "</b> " + esc(q.chM[c.metric] || c.metric) + (done ? " · " + q.chDone : "") + "</p>" +
        '<p class="my-muted bp-small">' + [c.rewardLabel ? esc(q.chReward.replace("{r}", c.rewardLabel)) : "", !c.started && c.startsAt ? esc(q.chSoon.replace("{d}", dShort(c.startsAt))) : "", c.endsAt ? esc(q.chUntil.replace("{d}", dShort(c.endsAt))) : ""].filter(Boolean).join(" · ") + "</p></div>";
    }).join("") + "</div></section>";
    if (y.comeback) h += '<p class="my-muted bp-small" style="margin-top:12px">💛 ' + esc(q.comeback.replace("{n}", y.comeback.afterDays)) + "</p>";
    if (y.plans && y.plans.length) h += '<section class="my-sec"><h2>' + q.plansH + '</h2><p class="my-muted">' + q.plansSub + '</p><div class="my-grid">' + y.plans.map(function (pl) {
      return '<div class="my-card"><h3>' + esc(pl.name) + "</h3><p>" + esc(q.planPer.replace("{n}", pl.haircutsPerMonth)) + (pl.durationMonths ? " · " + esc(q.planMonths.replace("{n}", pl.durationMonths)) : "") + (pl.monthlyPrice != null ? '<br><b class="my-cost">' + esc(q.perMonth.replace("{n}", pl.monthlyPrice)) + "</b>" : "") + "</p>" +
        (pl.benefits.length ? '<ul class="my-benefits">' + pl.benefits.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + "</ul>" : "") + (pl.renewal || pl.cancellation ? '<p class="my-muted bp-small">' + esc([pl.renewal, pl.cancellation].filter(Boolean).join(" · ")) + "</p>" : "") + "</div>";
    }).join("") + "</div></section>";
    if (y.birthday) {
      var bd = y.birthday, mm = bd.date ? bd.date.split("-") : ["", ""];
      var months = []; for (var i = 1; i <= 12; i++) months.push('<option value="' + pad2(i) + '"' + (mm[0] === pad2(i) ? " selected" : "") + ">" + esc(new Intl.DateTimeFormat(lang() === "he" ? "he-IL" : "en-GB", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2000, i - 1, 1)))) + "</option>");
      var days = []; for (var j = 1; j <= 31; j++) days.push('<option value="' + pad2(j) + '"' + (mm[1] === pad2(j) ? " selected" : "") + ">" + j + "</option>");
      h += '<section class="my-sec"><h2>' + q.bdH + "</h2>" + (bd.today ? '<div class="my-card gold my-bday"><h3>' + q.bdHappy + "</h3>" + (bd.benefit ? "<p>" + esc(q.bdGift.replace("{b}", bd.benefit)) + "</p>" : "") + "</div>" : "") +
        '<form class="my-form two my-card" id="bdForm" style="margin-top:12px" novalidate><p class="my-muted full" style="margin:0">' + esc(q.bdSub.replace("{b}", bd.benefit ? q.bdBen : "")) + '</p><label class="bp-field"><span class="sr-only">month</span><select name="m"><option value="">—</option>' + months.join("") + '</select></label><label class="bp-field"><span class="sr-only">day</span><select name="d"><option value="">—</option>' + days.join("") + "</select></label>" +
        '<div class="my-row full"><button class="bp-btn sm" type="submit">' + q.bdSave + "</button>" + (bd.set ? '<button type="button" class="bp-link" data-bd-del>' + q.bdDel + "</button>" : "") + "</div></form></section>";
    }
    return h;
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date()); }
  function p5Note(x) {
    var q = Q();
    return '<div class="my-note hot"><i aria-hidden="true">🎂</i><span>' + (x.today ? q.bdHappy : q.bdNear) + (x.benefit ? "<br>" + esc(q.bdGift.replace("{b}", x.benefit)) : "") + "</span></div>";
  }
  function nonce() { var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }

  function renderTabs() {
    var l = L(), keys = ["home", "appts", "club", "cut", "looks"], icons = [ICON.home, ICON.cal, ICON.crown, ICON.cut, ICON.img];
    tabsEl.hidden = false;
    tabsEl.innerHTML = keys.map(function (k, i) { return '<button type="button" data-tab="' + k + '"' + (S.tab === k ? ' aria-current="page"' : "") + ">" + icons[i] + "<span>" + l.tabs[i] + "</span></button>"; }).join("");
  }
  function render() {
    var l = L();
    document.title = l.title;
    if (S.phoneView) return renderPhoneView();
    if (!device()) return renderLogin();
    if (!S.data) { tabsEl.hidden = true; root.innerHTML = S.err ? '<p class="bp-err">' + esc(S.err) + '</p><div class="my-row"><button type="button" class="bp-btn sm" data-reload>' + (lang() === "he" ? "נסו שוב" : "Retry") + "</button></div>" : '<div class="my-skel"></div><div class="my-skel"></div><div class="my-skel"></div>'; return; }
    renderTabs();
    root.innerHTML = S.tab === "appts" ? viewAppts() : S.tab === "club" ? viewClub() : S.tab === "cut" ? viewCut() : S.tab === "looks" ? viewLooks() : viewHome();
    root.innerHTML += '<p style="margin-top:34px;text-align:center"><button type="button" class="bp-link" data-logout>' + l.logout + "</button></p>";
    hydratePhotos();
  }

  function renderLogin() {
    var l = L();
    tabsEl.hidden = true;
    root.innerHTML = '<div class="my-login"><p class="my-eyebrow">' + l.loginT + '</p><h1 class="my-hello">' + l.loginH + '</h1><p class="my-sub">' + l.loginSub + "</p>" +
      '<div class="my-card gold" style="margin-top:22px;text-align:start"><p class="my-muted">' + l.loginHow + '</p><div class="my-row"><a class="bp-btn" href="/book/">' + l.loginBook + "</a></div></div>" +
      '<form class="my-card my-form" id="phoneForm" style="margin-top:14px;text-align:start" novalidate><p class="my-muted">' + l.loginPhone + '</p><label class="bp-field">' + l.phone + '<input name="phone" type="tel" inputmode="tel" dir="ltr" autocomplete="tel" maxlength="20" placeholder="050-0000000"></label><p class="bp-err" role="alert" hidden></p><button class="bp-btn ghost" type="submit">' + l.show + "</button></form></div>";
    try { var me = JSON.parse(read(ME) || "null"); if (me && me.phone) root.querySelector("#phoneForm [name=phone]").value = me.phone; } catch (e) { /* ignore */ }
  }
  function renderPhoneView() {
    var l = L(), d = S.phoneView;
    tabsEl.hidden = true;
    var row = function (a) { return '<div class="my-appt"><b>' + esc(svcName(a.service)) + '</b><div class="my-appt-act"></div><p class="my-muted">' + esc(dShort(a.date)) + ' · <span dir="ltr">' + a.time + "</span> · " + (l.st[a.status] || a.status) + "</p></div>"; };
    root.innerHTML = '<p class="my-eyebrow">MY <span class="ilc">il.cutzz</span></p><h1 class="my-hello">' + l.hello.replace("{n}", esc(d.firstName)) + '</h1><p class="my-sub">' + l.visits.replace("{n}", d.visits) + "</p>" +
      '<section class="my-sec"><h2>' + l.upcoming + '</h2><div class="my-card">' + (d.upcoming.length ? d.upcoming.map(row).join("") : '<p class="my-muted">' + l.noNext + "</p>") + "</div></section>" +
      (S.phoneRef ? '<section class="my-sec"><h2>' + l.friends + "</h2>" + referralCard(S.phoneRef) + "</section>" : "") +
      '<section class="my-sec"><div class="my-lock">' + ICON.lock + "<span><b>" + l.lockT + "</b>" + l.lockS + '</span></div><div class="my-row"><a class="bp-btn sm" href="/book/">' + l.book + '</a><button type="button" class="bp-btn ghost sm" data-back-login>' + l.close + "</button></div></section>" +
      '<section class="my-sec"><h2>' + l.history + '</h2><div class="my-card">' + (d.history.length ? d.history.slice(0, 20).map(row).join("") : '<p class="my-muted">' + l.noHistory + "</p>") + "</div></section>";
  }

  // ───────── actions ─────────
  function load() {
    S.err = ""; render();
    return api("overview").then(function (d) { S.data = d; render(); }).catch(function (e) {
      if (e.status === 401) { store(DEV, null); S.data = null; render(); return; }
      S.err = L().err; render();
    });
  }
  function go(tab, focus) {
    S.tab = tab; render();
    try { history.replaceState(null, "", location.pathname + (tab === "home" ? "" : "#" + tab)); } catch (e) { /* ignore */ }
    var el = focus && document.getElementById(focus);
    window.scrollTo({ top: el ? el.getBoundingClientRect().top + window.pageYOffset - 80 : 0, behavior: reduce ? "auto" : "smooth" });
  }

  function sheet(html, onReady) {
    var box = document.createElement("div"); box.className = "my-sheet"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = '<div class="my-sheet-card"><div style="display:flex;justify-content:flex-end"><button type="button" class="bp-close" data-x aria-label="' + L().close + '">✕</button></div>' + html + "</div>";
    document.body.appendChild(box); var prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    function close() { box.remove(); document.body.style.overflow = prev; document.removeEventListener("keydown", key); }
    function key(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", key);
    box.addEventListener("click", function (e) { if (e.target === box || e.target.closest("[data-x]")) close(); });
    if (onReady) onReady(box, close);
    return close;
  }

  function openPhoto(id) {
    var l = L(), x = (S.data.photos || []).filter(function (p) { return p.id === id; })[0]; if (!x) return;
    var isRef = S.data.haircut && S.data.haircut.photoId === id;
    sheet('<img data-big alt="' + esc(x.note || "") + '"><form class="my-form" style="margin-top:12px" novalidate>' +
      '<label class="my-toggle">' + l.favorite + '<input type="checkbox" name="favorite"' + (x.favorite ? " checked" : "") + "></label>" +
      '<label class="my-toggle">' + l.shared + '<input type="checkbox" name="shared"' + (x.shared ? " checked" : "") + "></label>" +
      '<label class="bp-field">' + l.note + '<input name="note" maxlength="300" value="' + esc(x.note || "") + '"></label>' +
      '<label class="bp-field">' + P().kind + sel("kind", P().kinds, x.kind || "", false) + '</label><label class="bp-field">' + P().styleName + '<input name="styleName" maxlength="60" value="' + esc(x.styleName || "") + '"></label>' +
      ((S.data.history || []).some(function (a) { return a.status === "COMPLETED"; }) ? '<label class="bp-field">' + P().linkAppt + '<select name="appointmentId"><option value="">' + P().noLink + "</option>" + S.data.history.filter(function (a) { return a.status === "COMPLETED"; }).map(function (a) { return '<option value="' + a.id + '"' + (x.appointmentId === a.id ? " selected" : "") + ">" + esc(dShort(a.date) + " · " + svcName(a.service)) + "</option>"; }).join("") + "</select></label>" : "") +
      (S.data.upcoming && S.data.upcoming.length ? '<button type="button" class="bp-btn ghost sm" data-attach-next>' + P().attachNext + "</button>" : "") +
      '<div class="my-row">' + (isRef ? "" : '<button type="button" class="bp-btn ghost sm" data-use-next>' + l.useNext + "</button>") + '<button type="submit" class="bp-btn sm">' + L().saveCut + "</button></div>" +
      (window.MYPLUS ? window.MYPLUS.photoExtra(x) : "") +
      '<button type="button" class="bp-link" data-del style="color:#f0c7c2;margin-top:6px">' + l.del + "</button></form>", function (box, close) {
      photoUrl(id).then(function (u) { box.querySelector("[data-big]").src = u; }).catch(function () { /* ignore */ });
      var f = box.querySelector("form");
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        api("photo.update", { id: id, note: f.note.value, favorite: f.favorite.checked, sharedWithBarber: f.shared.checked })
          .then(function () { return api("photo.meta", { id: id, kind: f.kind.value || null, styleName: f.styleName.value, appointmentId: f.appointmentId ? f.appointmentId.value || null : undefined }); })
          .then(function () { close(); toast(l.saved); load(); }).catch(function () { toast(l.err); });
      });
      box.addEventListener("click", function (e) {
        if (e.target.closest("[data-del]")) {
          if (!confirm(l.delQ)) return;
          api("photo.delete", { id: id }).then(function () { if (photoUrls[id]) { URL.revokeObjectURL(photoUrls[id]); delete photoUrls[id]; } close(); load(); }).catch(function () { toast(l.err); });
        } else if (e.target.closest("[data-attach-next]")) {
          api("request.save", { appointmentId: S.data.upcoming[0].id, request: { photoId: id, style: x.styleName || null } }).then(function () { close(); toast(P().attached); load(); }).catch(function () { toast(l.err); });
        } else if (e.target.closest("[data-use-next]")) {
          var p = Object.assign({}, S.data.haircut || {}, { photoId: id });
          api("haircut.save", { profile: p }).then(function () { close(); toast(l.saved); load(); }).catch(function () { toast(l.err); });
        }
      });
    });
  }

  function openRating(apptId) {
    var l = L(), rating = 0, sr = 0;
    var starsRow = function (name) { return '<div class="crv-rate bp-rate" data-row="' + name + '" style="justify-content:flex-start;display:flex;gap:4px">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-n="' + n + '" aria-label="' + n + '/5" style="width:42px;height:42px;font-size:30px;color:#3a3833">★</button>'; }).join("") + "</div>"; };
    sheet('<h2 style="margin:0 0 6px;font-weight:300;font-size:24px">' + l.fb + "</h2>" + starsRow("r") + '<form class="my-form" style="margin-top:10px" novalidate><p class="bp-field" style="margin:0">' + l.fbService + "</p>" + starsRow("s") +
      '<label class="bp-field">' + l.fbText + '<textarea name="text" maxlength="600" rows="3"></textarea></label><label class="bp-field">' + l.fbSuggest + '<textarea name="suggestion" maxlength="600" rows="2"></textarea></label>' +
      '<label class="bp-check"><input type="checkbox" name="pub" checked> <span>' + l.fbPublic + '</span></label><p class="bp-err" role="alert" hidden></p><button class="bp-btn" type="submit">' + l.fbSend + "</button></form>", function (box, close) {
      function paint() { box.querySelectorAll("[data-row]").forEach(function (row) { var v = row.dataset.row === "r" ? rating : sr; row.querySelectorAll("[data-n]").forEach(function (b) { b.style.color = +b.dataset.n <= v ? "var(--gold)" : "#3a3833"; b.setAttribute("aria-pressed", String(+b.dataset.n === v)); }); }); }
      box.addEventListener("click", function (e) { var b = e.target.closest("[data-n]"); if (!b) return; if (b.closest("[data-row]").dataset.row === "r") rating = +b.dataset.n; else sr = +b.dataset.n; paint(); });
      var f = box.querySelector("form");
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var err = f.querySelector(".bp-err");
        if (!rating) { err.textContent = lang() === "he" ? "בחרו דירוג בכוכבים" : "Choose a star rating"; err.hidden = false; return; }
        api("review", { appointmentId: apptId, rating: rating, serviceRating: sr || null, text: f.text.value, suggestion: f.suggestion.value, publicConsent: f.pub.checked })
          .then(function () { try { localStorage.setItem("castel.review.done", String(Date.now())); } catch (x) { /* ignore */ } close(); toast(l.fbThanks); load();
            var he = lang() === "he";
            sheet(sheetTitle(he ? "תודה על הביקורת! 🙏" : "Thanks for your review! 🙏") + '<p style="opacity:.75;margin:6px 0 16px">' + (he ? "אם בא לך לעזור לנו עוד – אפשר לכתוב אותה גם בגוגל. זה לוקח חצי דקה ועוזר ללקוחות חדשים למצוא אותנו." : "Want to help us even more? Post it on Google too – it takes half a minute and helps new customers find us.") + '</p><a class="bp-btn full" href="https://g.page/r/CbJNoslLk_MiEBM/review" target="_blank" rel="noopener" data-x style="text-decoration:none">★ ' + (he ? "ביקורת בגוגל" : "Review on Google") + "</a>");
          })
          .catch(function () { err.textContent = l.err; err.hidden = false; });
      });
    });
  }

  // Phone photos are big: resize on the device before upload (max 1440px, JPEG) — faster and lighter.
  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1440, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        var q = 0.82, out = c.toDataURL("image/jpeg", q);
        while (out.length > 1150000 && q > 0.4) { q -= 0.12; out = c.toDataURL("image/jpeg", q); }
        resolve(out);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("invalid")); };
      img.src = url;
    });
  }

  root.addEventListener("click", function (e) {
    var t = e.target.closest("button, a"); if (!t) return;
    var l = L();
    if (t.dataset.tab) { e.preventDefault(); go(t.dataset.tab, t.dataset.focus); }
    else if (t.dataset.ics) {
      api("ics", { appointmentId: t.dataset.ics }).then(function (txt) {
        var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = "castel-appointment.ics"; document.body.appendChild(a); a.click(); a.remove();
      }).catch(function () { toast(l.err); });
    } else if (t.dataset.otw || t.dataset.here) {
      t.disabled = true;
      api(t.dataset.otw ? "arrival.on_the_way" : "arrival.arrived", { appointmentId: t.dataset.otw || t.dataset.here }).then(function () { toast(t.dataset.otw ? l.otwDone : l.hereDone); load(); })
        .catch(function (x) { t.disabled = false; toast(x.message === "too_early" ? l.tooEarly : l.err); });
    } else if (t.dataset.resched) { openResched(t.dataset.resched);
    } else if (t.dataset.earlier) { openEarlier(t.dataset.earlier);
    } else if (t.dataset.myrate) { openRateHaircut(t.dataset.myrate);
    } else if (t.dataset.shop) {
      if (!confirm(Q().shopQ.replace("{n}", t.dataset.cost).replace("{t}", t.dataset.title))) return;
      t.disabled = true; var nk = nonce();
      api("shop.redeem", { itemId: t.dataset.shop, nonce: nk }).then(function () { toast(Q().shopOk); load(); }).catch(function (x) { t.disabled = false; toast(Q().eOff[x.message] || l.err); load(); });
    } else if (t.dataset.claim) {
      t.disabled = true;
      api("offer.claim", { offerId: t.dataset.claim }).then(function () { toast(Q().offOk); load(); }).catch(function (x) { t.disabled = false; toast(Q().eOff[x.message] || l.err); load(); });
    } else if (t.hasAttribute("data-bd-del")) { api("birthday.save", { birthday: null }).then(function () { toast(l.saved); load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.lk) { S.looksFilter = t.dataset.lk; render();
    } else if (t.hasAttribute("data-passport")) { openPassport();
    } else if (t.hasAttribute("data-journey")) { openJourney();
    } else if (t.hasAttribute("data-wrapped")) { openWrapped();
    } else if (t.dataset.styleDel) { var hh = Object.assign({}, S.data.hair || {}); hh.styles = (hh.styles || []).filter(function (x) { return x !== t.dataset.styleDel; }); api("hair.save", { hair: hh }).then(function () { load(); }).catch(function () { toast(l.err); });
    } else if (t.hasAttribute("data-hair-clear")) { if (!confirm(P().hClearQ)) return; api("hair.save", { hair: {} }).then(function () { toast(l.saved); load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.goalProg) { var note = prompt(P().progPh); if (note && note.trim()) api("goal.progress", { id: t.dataset.goalProg, note: note }).then(function () { toast(l.saved); load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.goalDone) { api("goal.done", { id: t.dataset.goalDone, done: t.dataset.v === "1" }).then(function () { load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.goalDel) { if (!confirm(P().goalDel + "?")) return; api("goal.delete", { id: t.dataset.goalDel }).then(function () { load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.consultClose) { api("consult.close", { id: t.dataset.consultClose }).then(function () { load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.transfer) { openTransfer(t.dataset.transfer);
    } else if (t.dataset.transferCancel) { api("transfer.cancel", { appointmentId: t.dataset.transferCancel }).then(function () { load(); }).catch(function () { toast(l.err); });
    } else if (t.dataset.earlierGo) {
      if (!confirm(l.nEarlierQ.replace("{d}", dLong(t.dataset.day)).replace("{t}", t.dataset.lb))) return;
      t.disabled = true;
      api("reschedule.move", { appointmentId: t.dataset.earlierGo, date: t.dataset.day, start: Number(t.dataset.start) }).then(function () { toast(l.reschedOk); load(); })
        .catch(function (x) { t.disabled = false; toast(x.message === "slot_taken" ? l.reschedTaken : x.message === "too_late" ? l.reschedLate : l.err); load(); });
    } else if (t.dataset.cancel) {
      var cid = t.dataset.cancel;
      askYesNo(l.cancelQ).then(function (ok) {
        if (!ok) return;
        api("cancel", { appointmentId: cid }).then(function () { toast(lang() === "he" ? "התור בוטל ✓" : "Booking cancelled ✓"); load(); }).catch(function (x) { toast(x.message === "too_late" ? l.tooLate : l.err); });
      });
    } else if (t.dataset.rate) openRating(t.dataset.rate);
    else if (t.dataset.apcard) openApCard(t.dataset.apcard);
    else if (t.dataset.endSeries) {
      var sid = t.dataset.endSeries;
      askYesNo(lang() === "he" ? "לבטל את התור הקבוע? התורים הבאים שלו יבוטלו (תורים קרובים מדי לביטול אונליין יישארו)." : "End your regular appointment? Its upcoming visits will be cancelled.",
        lang() === "he" ? "כן, לבטל את התור הקבוע" : "Yes, end it", lang() === "he" ? "לא, להשאיר" : "No, keep it").then(function (ok) {
        if (!ok) return;
        api("recurring.end", { id: sid }).then(function (r) { toast(r.kept ? (lang() === "he" ? "התור הקבוע הסתיים. תור קרוב אחד נשאר, לביטולו צרו קשר." : "Ended. One near visit remains — contact us to cancel it.") : (lang() === "he" ? "התור הקבוע הסתיים ✓" : "Ended ✓")); load(); }).catch(function () { toast(l.err); });
      });
    }
    else if (t.dataset.request) openRequest(t.dataset.request);
    else if (t.dataset.scratch) openScratch(t.dataset.scratch);
    else if (t.dataset.leave) api("waitlist.leave", { id: t.dataset.leave }).then(load).catch(function () { toast(l.err); });
    else if (t.dataset.photoOpen) openPhoto(t.dataset.photoOpen);
    else if (t.hasAttribute("data-copy")) { (navigator.clipboard ? navigator.clipboard.writeText(S.ref.link) : Promise.reject()).then(function () { toast(l.copied); }).catch(function () { prompt("", S.ref.link); }); }
    else if (t.hasAttribute("data-share")) navigator.share({ title: "il.cutzz", text: l.shareText, url: S.ref.link }).catch(function () { /* cancelled */ });
    else if (t.hasAttribute("data-reload")) load();
    else if (t.hasAttribute("data-back-login")) { S.phoneView = null; S.phoneRef = null; render(); }
    else if (t.hasAttribute("data-logout")) { if (confirm(l.logout + "?")) { fetch(BASE + "/me/forget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ d: device() }) }).catch(function () { /* ignore */ }); store(DEV, null); S.data = null; render(); } }
  });
  tabsEl.addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) go(b.dataset.tab); });

  root.addEventListener("input", function (e) { var r = e.target; if (r.matches && r.matches("[data-ba-range]")) r.closest("[data-ba]").style.setProperty("--ba", r.value + "%"); });
  root.addEventListener("change", function (e) {
    var inp = e.target; if (!inp.matches("[data-upload]") || !inp.files || !inp.files[0]) return;
    var l = L(), lbl = inp.closest(".my-upload"), span = lbl.querySelector("span");
    span.textContent = l.uploading;
    resizeImage(inp.files[0]).then(function (dataUrl) { return api("photo.upload", { dataUrl: dataUrl }); })
      .then(function () { toast(l.saved); load(); })
      .catch(function (x) { span.textContent = l.upload; toast(x.message === "too_big" ? l.tooBig : x.message === "limit" ? l.limit : x.message === "invalid" ? l.badImg : l.err); });
  });

  root.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, l = L(), err = f.querySelector(".bp-err");
    if (f.id === "phoneForm") {
      fetch(BASE + "/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: f.phone.value }) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || "x"); return d; }); })
        .then(function (d) {
          S.phoneView = d; S.phoneRef = null; render(); window.scrollTo(0, 0);
          var ph = f.phone.value;
          api("referral.phone", { phone: ph }).then(function (x) { if (x.referral && S.phoneView) { S.phoneRef = x.referral; render(); } }).catch(function () { /* optional */ });
        })
        .catch(function () { err.textContent = l.notFound; err.hidden = false; });
    } else if (f.id === "cutForm") {
      var p = {}; ["style", "fade", "guards", "topLength", "beard", "styling", "notes", "photoId"].forEach(function (k) { p[k] = f[k].value; });
      api("haircut.save", { profile: p }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "bdForm") {
      if (!f.m.value || !f.d.value) { toast(l.err); return; }
      api("birthday.save", { birthday: f.m.value + "-" + f.d.value }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "hairForm") {
      var cur = S.data.hair || {}, styles = (cur.styles || []).slice(); if (f.newStyle.value.trim()) styles.unshift(f.newStyle.value.trim());
      api("hair.save", { hair: { type: f.type.value || null, texture: f.texture.value || null, length: f.elements.namedItem("length").value || null, styles: styles, products: f.products.value, styling: f.styling.value } }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "goalForm") {
      api("goal.add", { kind: f.kind.value, note: f.note.value }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "remForm") {
      api("reminder.save", { reminder: { enabled: f.enabled.checked, weeks: f.weeks.value ? +f.weeks.value : null } }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "consultForm") {
      var er = f.querySelector(".bp-err"), btn = f.querySelector("button[type=submit]"); er.hidden = true;
      if (f.question.value.trim().length < 5) { er.textContent = P().eCons.question; er.hidden = false; return; }
      btn.disabled = true;
      Promise.all([readFile(f.inspo), readFile(f.current)]).then(function (ph) { return api("consult.create", { question: f.question.value, preferredStyle: f.preferredStyle.value, goals: f.goals.value, inspoPhoto: ph[0], currentPhoto: ph[1] }); })
        .then(function () { toast(P().consSent); return load(); })
        .catch(function (x) { btn.disabled = false; er.textContent = P().eCons[x.message] || (x.message === "too_big" ? l.tooBig : x.message === "invalid" ? l.badImg : l.err); er.hidden = false; });
    } else if (f.id === "favForm") {
      var fv = { serviceId: f.serviceId.value || null, staffId: f.staffId ? f.staffId.value || null : null, days: [].slice.call(f.querySelectorAll("[name=days]:checked")).map(function (x) { return +x.value; }), fromMin: f.fromMin.value === "" ? null : +f.fromMin.value, toMin: f.toMin.value === "" ? null : +f.toMin.value };
      api("favorites.save", { favorites: fv }).then(function () { toast(l.saved); return load(); }).catch(function () { toast(l.err); });
    } else if (f.id === "wlForm") {
      var dates = [].slice.call(f.querySelectorAll("[name=dates]:checked")).map(function (x) { return x.value; }).slice(0, 5);
      if (!dates.length) { err.textContent = l.wlNone; err.hidden = false; return; }
      api("waitlist.join", { serviceId: f.serviceId.value, dates: dates, fromMin: +f.fromMin.value, toMin: +f.toMin.value, notify: f.notify.value })
        .then(function () { toast(l.saved); load(); }).catch(function (x) { err.textContent = x.message === "limit" ? (lang() === "he" ? "אפשר עד 3 בקשות פעילות." : "Up to 3 active requests.") : l.err; err.hidden = false; });
    }
  });

  // language toggle (same preference key as the rest of the site)
  function applyLang(lg) {
    var h = document.documentElement; h.lang = lg; h.dir = lg === "en" ? "ltr" : "rtl";
    try { localStorage.setItem("castel-lang", lg); } catch (e) { /* ignore */ }
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lang === lg)); });
    document.querySelectorAll("[data-t-aria]").forEach(function (el) { el.setAttribute("aria-label", T[lg][el.getAttribute("data-t-aria")]); });
    render();
  }
  document.querySelectorAll("[data-lang]").forEach(function (b) { b.addEventListener("click", function () { applyLang(b.dataset.lang); }); });

  // Shared helpers for my-plus.js (notification center, help & support, photo consent, share my look)
  window.CastelMY = { api: api, data: function () { return S.data; }, load: load, sheet: sheet, toast: toast, photoUrl: photoUrl, go: go, esc: esc, render: render };

  // A booking link opened here proves who the customer is → this device can open MY il.cutzz.
  var q = new URLSearchParams(location.search), bk = q.get("booking"), wantResched = q.get("resched") === "1";
  var start = function () {
    var h = (location.hash || "").slice(1); if (["appts", "club", "cut", "looks"].indexOf(h) >= 0) S.tab = h; applyLang(lang());
    // "שינוי מועד" from the booking page: open the picker for the next appointment once the data is in
    if (device()) load().then(function () { if (wantResched && S.data && S.data.upcoming[0] && S.data.upcoming[0].canCancel) openResched(S.data.upcoming[0].id); });
  };
  if (bk && /^[A-Za-z0-9_-]{20,64}$/.test(bk)) {
    fetch(BASE + "/me/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: bk, d: device() || undefined }) })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { if (d && d.deviceToken) store(DEV, d.deviceToken); history.replaceState(null, "", location.pathname); start(); })
      .catch(start);
  } else start();
})();
