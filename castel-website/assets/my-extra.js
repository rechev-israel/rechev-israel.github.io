/* MY il.cutzz: favourite haircuts from the gallery + message preferences. Fills placeholders that my.js renders. */
(function () {
  "use strict";
  var root = document.querySelector("[data-my-castel]"); if (!root) return;
  var API = "https://castel-studio-delta.vercel.app/api/public", ORIGIN = API.replace("/api/public", ""), site = null, favs = null, prefs = null, busy = {};
  var M = function () { return window.CastelMY; }, he = function () { return document.documentElement.lang !== "en"; }, L = function (h, e) { return he() ? h : e; };
  // hearts tapped before the first booking live only on this phone: send them to the customer card
  function localFavs() { try { return (JSON.parse(localStorage.getItem("castel.favLooks")) || []).filter(function (x) { return typeof x === "string" && !/^site-/.test(x); }); } catch (e) { return []; } }
  function favHtml() {
    var list = favs && site ? site.looks.filter(function (l) { return favs.indexOf(l.id) >= 0; }) : [], esc = M().esc;
    return '<section class="my-sec"><h2>' + L("תספורות ששמרתי מהגלריה", "Saved from the gallery") + "</h2>" + (list.length ? '<div class="my-gal">' + list.map(function (l) {
      var u = l.images[0]; u = u.indexOf("/api/") === 0 ? ORIGIN + u : u;
      return '<div><figure class="my-ph"><img src="' + esc(u) + '" alt="' + esc(L(l.dhe, l.den || l.dhe) || l.he) + '" loading="lazy"><figcaption>' + esc(L(l.he, l.en || l.he)) + '</figcaption></figure><div class="my-row" style="margin-top:8px"><a class="bp-btn sm" href="/book/?look=' + encodeURIComponent(l.id) + (l.service ? "&service=" + encodeURIComponent(l.service.id) : "") + '">' + L("לקבוע כזה", "Book this") + '</a><button type="button" class="bp-link" data-mx-rm="' + esc(l.id) + '">' + L("הסרה", "Remove") + "</button></div></div>";
    }).join("") + "</div>" : '<p class="my-muted">' + L('עוד לא שמרת תספורות. בגלריה לוחצים על הלב. ', "Nothing saved yet. Tap the heart in the gallery. ") + '<a class="bp-link" href="/#gallery">' + L("לגלריה", "Open gallery") + "</a></p>") + "</section>";
  }
  function prefsHtml() {
    if (!prefs) return "";
    var rows = [["reminders", L("תזכורת לפני התור", "Reminder before my appointment")], ["rebook", L("הצעה לתור הבא", "Suggestion for my next visit")], ["birthday", L("ברכה ליום ההולדת", "Birthday message")], ["review", L("בקשת משוב אחרי הביקור", "Feedback request after a visit")]];
    var ck = function (n, on, t) { return '<label class="bp-check" style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" name="' + n + '"' + (on ? " checked" : "") + "><span>" + t + "</span></label>"; };
    return '<section class="my-sec"><h2>' + L("אילו הודעות לקבל?", "Which messages do you want?") + '</h2><form class="my-card" data-mx-prefs>' + rows.map(function (r) { return ck(r[0], prefs.prefs[r[0]], r[1]); }).join("") + ck("marketing", prefs.marketing, L("מבצעים ועדכונים. אפשר לבטל בכל רגע.", "Offers and news. Cancel anytime.")) + '<button class="bp-btn sm" type="submit" style="margin-top:8px">' + L("שמירה", "Save") + "</button></form></section>";
  }
  function fill() {
    if (!M()) return;
    var f = root.querySelector('[data-mx="favs"]'), p = root.querySelector('[data-mx="prefs"]');
    if (f && !f.firstChild) {
      if (favs && site) f.innerHTML = favHtml();
      else if (!busy.f) { busy.f = 1; var mine = localFavs(); Promise.all([mine.length ? M().api("looks.save", { looks: mine }) : M().api("looks.list"), fetch(API + "/site").then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })]).then(function (x) { favs = x[0].looks; site = x[1]; fill(); }).catch(function () { /* the rest of the page works */ }).then(function () { busy.f = 0; }); }
    }
    if (p && !p.firstChild) {
      if (prefs) p.innerHTML = prefsHtml();
      else if (!busy.p) { busy.p = 1; M().api("prefs.get").then(function (d) { prefs = d; fill(); }).catch(function () { /* optional */ }).then(function () { busy.p = 0; }); }
    }
  }
  root.addEventListener("click", function (e) {
    var b = e.target.closest("[data-mx-rm]"); if (!b) return; b.disabled = true;
    M().api("looks.remove", { id: b.dataset.mxRm }).then(function (d) {
      favs = d.looks; try { localStorage.setItem("castel.favLooks", JSON.stringify(favs)); } catch (x) { /* private mode */ }
      root.querySelector('[data-mx="favs"]').innerHTML = favHtml();
    }).catch(function () { b.disabled = false; M().toast(L("משהו השתבש. נסו שוב.", "Something went wrong.")); });
  });
  root.addEventListener("submit", function (e) {
    var f = e.target; if (!f.hasAttribute("data-mx-prefs")) return; e.preventDefault();
    var v = {}; ["reminders", "rebook", "birthday", "review"].forEach(function (k) { v[k] = f.elements[k].checked; });
    M().api("prefs.save", { prefs: v, marketing: f.elements.marketing.checked }).then(function (d) { prefs = d; M().toast(L("ההעדפות נשמרו ✓", "Saved ✓")); }).catch(function () { M().toast(L("משהו השתבש. נסו שוב.", "Something went wrong.")); });
  });
  new MutationObserver(fill).observe(root, { childList: true, subtree: true });
  fill();
})();
