/* il.cutzz — TITANIUM EDITION · presentation helpers only.
   Adds decorative elements (service icons, the hero's 3D chrome object, the mobile
   glass dock on the home page). It never reads or changes booking state, data or
   any request: every link and button it creates points at an existing page/anchor
   or forwards a click to an existing control. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var he = function () { return (document.documentElement.lang || "he") !== "en"; };

  /* ── icons (stroke, 24px grid) ── */
  var P = {
    scissors: '<circle cx="6" cy="6.5" r="2.6"/><circle cx="6" cy="17.5" r="2.6"/><path d="M8.2 8l11.3 9.5M8.2 16L19.5 6.5M13 12h.01"/>',
    razor: '<path d="M4 15.5l9.5-9.5a2 2 0 012.8 0l1.7 1.7a2 2 0 010 2.8L8.5 20H4v-4.5z"/><path d="M11 8.5l4.5 4.5M4 20l3-3"/>',
    beard: '<path d="M5 6c0 7 2.6 13 7 13s7-6 7-13"/><path d="M8.5 11.5c1.2.9 2.3 1.3 3.5 1.3s2.3-.4 3.5-1.3M10 16h4"/>',
    crown: '<path d="M3.5 8l4.2 3.6L12 5l4.3 6.6L20.5 8l-1.6 10H5.1L3.5 8z"/><path d="M5.5 21h13"/>',
    spark: '<path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7L12 3z"/><path d="M18.5 16.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
    clipper: '<rect x="7" y="7" width="10" height="14" rx="3"/><path d="M7 7l1-3h8l1 3M9.5 4V2.5M12 4V2.5M14.5 4V2.5M10 12h4M10 15h4"/>',
    comb: '<path d="M3.5 9.5h17v3h-17z"/><path d="M5.5 12.5V18M8 12.5V18M10.5 12.5V18M13 12.5V18M15.5 12.5V18M18 12.5V18"/>',
    drop: '<path d="M12 3.5c3.3 4.2 5.5 7.4 5.5 10a5.5 5.5 0 01-11 0c0-2.6 2.2-5.8 5.5-10z"/>',
    home: '<path d="M4 11l8-6.5 8 6.5V20a1 1 0 01-1 1h-4.5v-5.5h-5V21H5a1 1 0 01-1-1v-9z"/>',
    academy: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5 2.5 9z"/><path d="M6.5 11v4.5c1.6 1.4 3.4 2 5.5 2s3.9-.6 5.5-2V11M21.5 9v5"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 14.5l2 2 3.5-3.5"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.7 4-5.6 7.5-5.6s6.3 1.9 7.5 5.6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>'
  };
  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || P.comb) + "</svg>";
  }

  /* ── service icons: chosen from the service name already on screen ── */
  function iconFor(el) {
    var n = ((el.querySelector(".bp-svc-name") || {}).textContent || "").toLowerCase();
    if (el.classList.contains("model") || /מודליסט|model/.test(n)) return "spark";
    if (el.classList.contains("prem") || /פרימיום|premium|vip/.test(n)) return "crown";
    if (/זקן|beard/.test(n)) return "beard";
    if (/גזיר|מספר|scissor/.test(n)) return "scissors";
    if (/גילוח|razor|shave/.test(n)) return "razor";
    if (/צבע|גוון|color|colour|bleach/.test(n)) return "drop";
    if (/ילד|kid|child|נוער/.test(n)) return "comb";
    if (/תספורת|תיספורת|גבר|haircut|cut|fade/.test(n)) return "clipper";
    return "comb";
  }
  function decorate() {
    var list = document.querySelectorAll(".bp-svc:not([data-ti])");
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      el.setAttribute("data-ti", "1");
      var s = document.createElement("span");
      s.className = "ti-ic";
      s.setAttribute("aria-hidden", "true");
      s.innerHTML = svg(iconFor(el));
      el.insertBefore(s, el.firstChild);
    }
  }
  var queued = false;
  function schedule() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; decorate(); }); }
  decorate();
  if (window.MutationObserver) new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });

  /* ── home: 3D chrome object behind the hero text ── */
  var hero = document.querySelector(".hero");
  if (hero && !hero.querySelector(".ti-orb")) {
    var orb = document.createElement("div");
    orb.className = "ti-orb";
    orb.setAttribute("aria-hidden", "true");
    orb.innerHTML = '<div class="ti-sys"><i></i><i></i><i></i><b></b></div>';
    var wrap = hero.querySelector(".wrap");
    hero.insertBefore(orb, wrap || null);
    // gentle parallax with the finger/mouse (presentation only)
    if (!reduce) {
      var sys = orb.firstChild, tx = 0, ty = 0, raf = 0;
      var move = function (x, y) {
        tx = (x / innerWidth - .5) * 14; ty = (y / innerHeight - .5) * -14;
        if (!raf) raf = requestAnimationFrame(function () { raf = 0; orb.style.transform = "rotateX(" + ty.toFixed(2) + "deg) rotateY(" + tx.toFixed(2) + "deg)"; });
      };
      addEventListener("pointermove", function (e) { move(e.clientX, e.clientY); }, { passive: true });
      if (sys) orb.style.transition = "transform .8s cubic-bezier(.22,.8,.14,1)";
    }
  }

  /* ── home: floating Liquid Glass dock (mobile) ── */
  if (document.body.getAttribute("data-page") === "home" && !document.querySelector(".ti-dock")) {
    var T = {
      he: { home: "ראשי", course: "הקורס", book: "קביעת תור", my: "אזור אישי", menu: "תפריט", nav: "ניווט מהיר" },
      en: { home: "Home", course: "Course", book: "Book", my: "My area", menu: "Menu", nav: "Quick navigation" }
    };
    var dock = document.createElement("nav");
    dock.className = "ti-dock";
    var render = function () {
      var t = T[he() ? "he" : "en"];
      dock.setAttribute("aria-label", t.nav);
      dock.innerHTML =
        '<a href="#home" data-ti-sec="home">' + svg("home") + "<span>" + t.home + "</span></a>" +
        '<a href="#programs" data-ti-sec="programs">' + svg("academy") + "<span>" + t.course + "</span></a>" +
        '<a class="ti-dock-book" href="/book/" data-book>' + svg("calendar") + "<span>" + t.book + "</span></a>" +
        '<a href="/my/">' + svg("user") + "<span>" + t.my + "</span></a>" +
        '<button type="button" data-ti-menu aria-controls="mmenu">' + svg("menu") + "<span>" + t.menu + "</span></button>";
      mark();
    };
    var mark = function () {
      var y = scrollY, h = innerHeight, cur = "home";
      var pr = document.getElementById("programs"), cu = document.getElementById("curriculum");
      if (y > h * .6) cur = "";
      if (pr) {
        var top = pr.getBoundingClientRect().top + y, end = (cu ? cu.getBoundingClientRect().bottom : pr.getBoundingClientRect().bottom) + y;
        if (y + h * .5 >= top && y + h * .5 <= end) cur = "programs";
      }
      var as = dock.querySelectorAll("[data-ti-sec]");
      for (var i = 0; i < as.length; i++) {
        var on = as[i].getAttribute("data-ti-sec") === cur;
        as[i].classList.toggle("on", on);
        if (on) as[i].setAttribute("aria-current", "location"); else as[i].removeAttribute("aria-current");
      }
    };
    dock.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-ti-menu]");
      if (!b) return;
      var burger = document.getElementById("burger"); // the existing menu control does all the work
      if (burger) burger.click();
    });
    render();
    document.body.appendChild(dock);
    var ticking = false;
    addEventListener("scroll", function () { if (ticking) return; ticking = true; requestAnimationFrame(function () { ticking = false; mark(); }); }, { passive: true });
    if (window.MutationObserver) new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
})();
