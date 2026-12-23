/* il.cutzz premium: live menu, two entrances, shoppable gallery, banner/offers, academy facts and application form.
   Everything comes from the owner's system. If it cannot be reached, the page keeps working with its own content. */
(function () {
  "use strict";
  var API = "https://castel-studio-delta.vercel.app/api/public", ORIGIN = API.replace("/api/public", "");
  var FAV = "castel.favLooks", DEV = "castel.booking.device", data = null, services = null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var he = function () { return document.documentElement.lang !== "en"; };
  var L = function (h, e) { return he() ? h : e; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var src = function (u) { return u.indexOf("/api/") === 0 ? ORIGIN + u : u; };
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function device() { var d = read(DEV); return d && /^[A-Za-z0-9_-]{30,64}$/.test(d) ? d : ""; }
  function getJson(u) { return fetch(u, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }); }
  function portal(action, extra) { return fetch(API + "/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ action: action, device: device() }, extra || {})) }).then(function (r) { return r.ok ? r.json() : null; }); }
  function toast(m) { var t = document.createElement("div"); t.setAttribute("role", "status"); t.textContent = m; t.style.cssText = "position:fixed;z-index:500;bottom:calc(104px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);max-width:88vw;padding:12px 20px;border-radius:99px;background:#eef0f3;color:#0b0c0e;font-size:15px"; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }

  // ───────── live menu: names, prices and durations straight from the booking system ─────────
  var EXTRA = { both: /זקן.*(תספורת|שיער)|תספורת.*זקן/, design: /פנסים|עיצוב/ };
  window.IlServices = { html: function (cfg, pad) {
    if (!services) return null;
    var rows = services.map(function (s) {
      return { name: L(s.he, s.en || s.he), sub: he() && s.en && s.en !== s.he ? s.en : "", d: L(s.dhe, s.den || s.dhe) || "", price: s.price, dur: s.durationMin, href: "/book/?service=" + encodeURIComponent(s.id), cta: L("קביעת תור", "Book") };
    });
    // Advertised services that are not bookable online yet: arranged by WhatsApp, so a customer is never sent to the wrong service.
    cfg.forEach(function (s) {
      var k = /\+/.test(s.he) ? "both" : /פנסים/.test(s.he) ? "design" : ""; if (!k || services.some(function (x) { return EXTRA[k].test(x.he); })) return;
      rows.push({ name: L(s.he, s.en), sub: he() ? s.en : "", d: L(s.dhe, s.den) || "", price: s.price, dur: 0, href: "https://wa.me/972555711239?text=" + encodeURIComponent(L("היי, אשמח לקבוע ", "Hi, I'd like to book: ") + L(s.he, s.en)), cta: L("תיאום בוואטסאפ", "Arrange on WhatsApp") });
    });
    return rows.map(function (s, i) {
      return '<article class="svc"><span class="num" aria-hidden="true">' + pad(i + 1) + "</span><h3>" + esc(s.name) + (s.sub ? '<small lang="en">' + esc(s.sub) + "</small>" : "") + "</h3><p>" + esc(s.d) + (s.dur ? '<span class="dur">' + L("כ־" + s.dur + " דקות", "About " + s.dur + " min") + "</span>" : "") + '</p><span class="price"><sup>₪</sup>' + s.price + '</span><a class="btn sm ghost" href="' + esc(s.href) + '">' + s.cta + '<span class="sr"> · ' + esc(s.name) + "</span></a></article>";
    }).join("");
  } };

  // ───────── gallery ─────────
  function favs() { try { var a = JSON.parse(read(FAV) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function toggleFav(id) {
    var a = favs(), on = a.indexOf(id) < 0; a = on ? a.concat(id) : a.filter(function (x) { return x !== id; }); store(FAV, JSON.stringify(a.slice(-60)));
    if (device() && !/^site-/.test(id)) portal(on ? "looks.save" : "looks.remove", on ? { looks: [id] } : { id: id }).catch(function () { /* kept on the device */ });
    document.querySelectorAll('[data-fav="' + id + '"]').forEach(function (b) { b.setAttribute("aria-pressed", String(on)); b.innerHTML = b.classList.contains("l-fav") ? (on ? "♥" : "♡") : (on ? "♥ " : "♡ ") + L("מועדפים", "Favourite"); });
    toast(on ? L("נשמר במועדפים", "Saved to favourites") : L("הוסר מהמועדפים", "Removed"));
  }
  // The works already on the page, until the owner manages them in the system (no invented price or duration).
  function siteLooks() {
    return typeof CONFIG === "undefined" ? [] : CONFIG.gallery.map(function (g, i) { return { id: "site-" + i, he: { "Hair Design": "עיצוב בשיער", "Highlights": "גוונים", "Curly Taper": "טייפר לשיער מתולתל", "Freestyle Design": "עיצוב פריסטייל", "Skin Fade": "סקין פייד", "Textured Crop": "קרופ טקסטורה" }[g.title] || g.title, en: g.title, dhe: g.alt.he, den: g.alt.en, cat: g.cat, images: ["/" + g.src], service: null }; });
  }
  function looks() { return data && data.looks && data.looks.length ? data.looks : siteLooks(); }
  function meta(l) { return l.service ? "₪" + l.service.price + " · " + L("כ־" + l.service.durationMin + " דקות", "about " + l.service.durationMin + " min") : L("מחיר לפי השירות שבוחרים", "Price by chosen service"); }
  function wantUrl(l) { return "/book/?look=" + encodeURIComponent(l.id) + (l.service ? "&service=" + encodeURIComponent(l.service.id) : ""); }
  function want(l) { // remember the reference so the barber sees it, whichever way the customer continues
    if (/^site-/.test(l.id)) store("castel.pendingStyle", JSON.stringify({ style: l.he + " (" + l.en + ")", until: Date.now() + 14 * 864e5 }));
    location.href = wantUrl(l);
  }
  window.IlLooks = {
    cats: function () { return looks().map(function (l) { return l.cat; }); },
    render: function (grid, cat) {
      var f = favs();
      grid.className = "grid looks";
      grid.innerHTML = looks().filter(function (l) { return cat === "all" || l.cat === cat; }).map(function (l) {
        var on = f.indexOf(l.id) >= 0, name = L(l.he, l.en || l.he);
        return '<article class="look"><button type="button" class="l-fav" data-fav="' + esc(l.id) + '" aria-pressed="' + on + '" aria-label="' + esc(L("שמירה במועדפים: ", "Save: ") + name) + '">' + (on ? "♥" : "♡") + '</button><button type="button" class="l-open" data-look="' + esc(l.id) + '" aria-label="' + esc(L("פרטים: ", "Details: ") + name) + '"><img src="' + esc(src(l.images[0])) + '" alt="' + esc(L(l.dhe, l.den || l.dhe) || name) + '" loading="lazy" decoding="async">' + (l.images.length > 1 ? '<span class="l-n">' + l.images.length + " " + L("זוויות", "angles") + "</span>" : "") + '</button><div class="l-body"><h3>' + esc(name) + '</h3><span class="l-meta">' + esc(meta(l)) + '</span><button type="button" class="btn l-want" data-want="' + esc(l.id) + '">' + L("אני רוצה בדיוק כזה", "I want exactly this") + "</button></div></article>";
      }).join("");
    }
  };
  function byId(id) { return looks().filter(function (l) { return l.id === id; })[0]; }
  function video(u) {
    var y = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/.exec(u), v = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u);
    if (y || v) return '<iframe class="pm-video" src="' + (y ? "https://www.youtube-nocookie.com/embed/" + y[1] : "https://player.vimeo.com/video/" + v[1]) + '" title="' + L("סרטון", "Video") + '" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>';
    if (/\.(mp4|webm|mov)(\?|$)/i.test(u)) return '<video class="pm-video" src="' + esc(u) + '" controls playsinline preload="metadata"></video>';
    return "";
  }
  function openLook(id, from) {
    var l = byId(id); if (!l) return;
    var name = L(l.he, l.en || l.he), on = favs().indexOf(l.id) >= 0, v = l.video ? video(l.video) : "";
    var box = document.createElement("div"); box.className = "pm-sheet"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", name);
    box.innerHTML = '<div class="pm-card"><button type="button" class="pm-x" data-x aria-label="' + L("סגירה", "Close") + '">✕</button><div class="pm-shots" tabindex="0" dir="ltr">' + l.images.map(function (i) { return '<img src="' + esc(src(i)) + '" alt="' + esc(L(l.dhe, l.den || l.dhe) || name) + '">'; }).join("") + v + '</div><div class="pm-info"><h2>' + esc(name) + '</h2><p class="pm-price">' + esc(meta(l)) + "</p>" + (L(l.dhe, l.den || l.dhe) ? "<p>" + esc(L(l.dhe, l.den || l.dhe)) + "</p>" : "") + (l.images.length + (v ? 1 : 0) > 1 ? '<p class="mr-note">' + L("מחליקים לצדדים לעוד זוויות", "Swipe for more angles") + "</p>" : "") + (l.video && !v ? '<p><a href="' + esc(l.video) + '" target="_blank" rel="noopener">' + L("לסרטון", "Watch the video") + "</a></p>" : "") + '<div class="pm-row"><button type="button" class="btn ghost" data-fav="' + esc(l.id) + '" aria-pressed="' + on + '">' + (on ? "♥ " : "♡ ") + L("מועדפים", "Favourite") + '</button><button type="button" class="btn ghost" data-share>' + L("שיתוף", "Share") + '</button></div><button type="button" class="btn pm-go" data-want="' + esc(l.id) + '">' + L("אני רוצה בדיוק כזה", "I want exactly this") + '</button><p class="mr-note">' + L("כל שיער מתנהג אחרת. בכיסא מתאימים את התספורת בדיוק אליך.", "Every head of hair is different. We tailor the cut to you in the chair.") + "</p></div></div>";
    document.body.appendChild(box); document.body.classList.add("pm-lock");
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add("show"); }); });
    var close = function () { document.removeEventListener("keydown", key); document.body.classList.remove("pm-lock"); box.remove(); if (from && from.focus) from.focus(); };
    var key = function (e) {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab") return;
      var f = box.querySelectorAll("button, a[href], iframe, video, [tabindex]"), a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener("keydown", key); $("[data-x]", box).focus({ preventScroll: true });
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-x]")) return close();
      if (e.target.closest("[data-share]")) {
        var u = location.origin + "/?look=" + encodeURIComponent(l.id) + "#gallery";
        if (navigator.share) navigator.share({ title: name + " · il.cutzz", url: u }).catch(function () { /* cancelled */ });
        else if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast(L("הקישור הועתק", "Link copied")); });
      }
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-fav],[data-want],[data-look]"); if (!b) return;
    if (b.dataset.fav) return toggleFav(b.dataset.fav);
    if (b.dataset.want) { var l = byId(b.dataset.want); if (l) want(l); return; }
    openLook(b.dataset.look, b);
  });

  // ───────── owner content ─────────
  function put(id, html, place) { var o = document.getElementById(id); if (o) o.remove(); if (!html) return; var d = document.createElement("div"); d.id = id; d.innerHTML = html; place(d); }
  function dateTxt(d) { return new Intl.DateTimeFormat(he() ? "he-IL" : "en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(d + "T12:00:00Z")); }
  function render() {
    if (services && typeof renderServices === "function" && $("#svcList")) renderServices();
    if ($("#grid")) { renderFilters(); renderGalleries(); }
    if (!data) return;
    var b = data.banner, tx = b && (L(b.he, b.en) || b.he || b.en), main = $("#main");
    put("pmBanner", tx ? (b.href ? '<a class="pm-banner" href="' + esc(b.href) + '">' : '<div class="pm-banner">') + esc(tx) + (b.href ? "</a>" : "</div>") : "", function (d) { var h = $("#home, #top"); if (h) h.querySelector(".wrap").insertAdjacentElement("afterbegin", d); else if (main) main.prepend(d); });
    var sl = $("#svcList");
    if (sl) put("pmOffers", data.offers.length ? '<div class="pm-offers">' + data.offers.map(function (o) { return '<div class="pm-offer"><b>' + esc(L(o.titleHe, o.titleEn || o.titleHe)) + "</b>" + (L(o.textHe, o.textEn || o.textHe) || o.until ? "<p>" + esc(L(o.textHe, o.textEn || o.textHe)) + (o.until ? " · " + L("עד ", "until ") + dateTxt(o.until) : "") + "</p>" : "") + "</div>"; }).join("") + "</div>" : "", function (d) { sl.parentNode.insertBefore(d, sl); });
    var gs = $("#gateShop"), ga = $("#gateAcad");
    if (gs && L(data.hero.shopHe, data.hero.shopEn)) gs.textContent = L(data.hero.shopHe, data.hero.shopEn);
    if (ga && L(data.hero.academyHe, data.hero.academyEn)) ga.textContent = L(data.hero.academyHe, data.hero.academyEn);
    var g = $("#filters");
    if (g) put("pmMirror", data.mirror.on ? '<div class="pm-strip"><div><h3>' + L("איך זה ייראה עליך?", "How would it look on you?") + "</h3><p>" + L("מראת AI: מעלים תמונה ורואים הדמיה של התספורת לפני שקובעים.", "AI Mirror: upload a photo and preview the cut before you book.") + '</p></div><a class="btn" href="/mirror/">' + L("לנסות עכשיו", "Try it") + "</a></div>" : "", function (d) { g.parentNode.insertBefore(d, g); });
    var reg = $("#register");
    if (reg && document.body.getAttribute("data-page") !== "home") {
      var a = data.academy, eq = L(a.equipment.he, a.equipment.en || a.equipment.he), pay = L(a.payment.he, a.payment.en || a.payment.he), h = "";
      if (a.next) h += "<div><h2>" + L("המחזור הבא", "Next course") + '</h2><p class="pm-next"><b>' + dateTxt(a.next.date) + "</b><span>" + (a.next.format === "GROUP" ? L("מסלול קבוצתי", "Group") : L("מסלול אישי", "Private")) + (a.next.seatsLeft != null ? " · " + (a.next.seatsLeft === 1 ? L("נשאר מקום אחד", "1 place left") : L("נשארו " + a.next.seatsLeft + " מקומות", a.next.seatsLeft + " places left")) : "") + "</span></p></div>";
      if (a.video) h += "<div><h2>" + L("להכיר את המדריך", "Meet the instructor") + "</h2>" + (video(a.video) || '<a class="btn ghost" href="' + esc(a.video) + '" target="_blank" rel="noopener">' + L("לצפייה בסרטון", "Watch the video") + "</a>") + "</div>";
      if (eq || pay) h += '<div class="pm-two">' + (eq ? "<div><h2>" + L("ציוד", "Equipment") + "</h2><p>" + esc(eq) + "</p></div>" : "") + (pay ? "<div><h2>" + L("אפשרויות תשלום", "Payment options") + "</h2><p>" + esc(pay) + "</p></div>" : "") + "</div>";
      if (a.works.length) h += "<div><h2>" + L("עבודות של תלמידים", "Student work") + '</h2><div class="pm-works">' + a.works.map(function (u) { return '<img src="' + esc(src(u)) + '" alt="' + L("עבודה של תלמיד באקדמיה", "Work by an academy student") + '" loading="lazy">'; }).join("") + "</div></div>";
      if (a.testimonials.length) h += "<div><h2>" + L("תלמידים מספרים", "Students say") + '</h2><div class="pm-quotes">' + a.testimonials.map(function (x) { return "<blockquote>" + esc(x.text) + "<cite>" + esc(x.displayName) + "</cite></blockquote>"; }).join("") + "</div></div>";
      put("pmAcad", h ? '<section class="s"><div class="wrap pm-acad">' + h + "</div></section>" : "", function (d) { reg.parentNode.insertBefore(d, reg); });
    }
  }

  // ───────── academy application form → leads in the management system ─────────
  function form() {
    var reg = $("#register .wrap"); if (!reg || document.body.getAttribute("data-page") === "home") return;
    put("pmForm", '<form class="pm-form" novalidate><label>' + L("שם מלא", "Full name") + '<input name="name" autocomplete="name" required maxlength="100"></label><label>' + L("טלפון", "Phone") + '<input name="phone" type="tel" dir="ltr" autocomplete="tel" required maxlength="20"></label><label class="full">' + L("איזה מסלול מעניין אותך?", "Which program?") + '<select name="track"><option value="">' + L("עוד לא החלטתי", "Not sure yet") + "</option><option>" + L("מסלול קבוצתי", "Group") + "</option><option>" + L("מסלול אישי VIP", "Private VIP") + '</option></select></label><label class="full">' + L("כמה מילים עליך (לא חובה)", "About you (optional)") + '<textarea name="message" rows="3" maxlength="800"></textarea></label><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><label class="ck full"><input type="checkbox" name="consent"><span>' + L('אפשר לחזור אליי בנוגע לקורס. <a href="/privacy/">מדיניות פרטיות</a>', 'You may contact me about the course. <a href="/privacy/">Privacy policy</a>') + '</span></label><button class="btn lg full" type="submit">' + L("שליחת בקשת הרשמה", "Send application") + '</button><p class="msg full" role="status" aria-live="polite"></p></form><p class="mr-note" style="margin-top:22px"><a href="' + ORIGIN + '/student">' + L("כבר לומדים אצלנו? לאזור התלמידים", "Already a student? Sign in") + "</a></p>", function (d) { reg.appendChild(d); });
  }
  document.addEventListener("submit", function (e) {
    var f = e.target; if (!f.classList || !f.classList.contains("pm-form")) return; e.preventDefault();
    var m = $(".msg", f), b = $("button[type=submit]", f), name = f.elements.name.value.trim(), phone = f.elements.phone.value.trim();
    if (name.length < 2 || phone.replace(/\D/g, "").length < 9) { m.textContent = L("נא למלא שם וטלפון.", "Please fill in name and phone."); return; }
    if (!f.consent.checked) { m.textContent = L("נא לאשר שאפשר לחזור אליך.", "Please agree to be contacted."); return; }
    b.disabled = true; m.textContent = L("שולח…", "Sending…");
    fetch(API + "/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name, phone: phone, kind: "academy", source: "website:/academy", consent: true, website: f.website.value, message: [f.track.value, f.message.value.trim()].filter(Boolean).join(" · ") || undefined }) })
      .then(function (r) { if (!r.ok) throw r.status; f.reset(); m.textContent = L("קיבלנו! נחזור אליך בהקדם.", "Got it! We'll be in touch soon."); })
      .catch(function (s) { m.textContent = s === 429 ? L("נשלחו כמה בקשות. נסו שוב בעוד כמה דקות.", "Too many requests. Try again in a few minutes.") : s === 422 ? L("משהו בפרטים לא תקין. בדקו את הטלפון.", "Please check your details.") : L("לא הצלחנו לשלוח. נסו שוב או כתבו לנו בוואטסאפ.", "Could not send. Please try again or use WhatsApp."); })
      .then(function () { b.disabled = false; });
  });

  form(); render();
  new MutationObserver(function () { form(); render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  if ($("#svcList")) getJson(API + "/booking/config").then(function (d) { if (d && d.services && d.services.length) { services = d.services; render(); } }).catch(function () { /* page content stays */ });
  getJson(API + "/site").then(function (d) {
    if (!d || !d.looks) return; data = d; render();
    var q = new URLSearchParams(location.search).get("look"); if (q && byId(q)) openLook(q);
    if (device() && d.looks.length) portal("looks.save", { looks: favs().filter(function (x) { return !/^site-/.test(x); }) }).then(function (r) { if (r && r.looks) { store(FAV, JSON.stringify(r.looks.concat(favs().filter(function (x) { return /^site-/.test(x); })))); render(); } }).catch(function () { /* optional */ });
  }).catch(function () { /* page content stays */ });
})();
