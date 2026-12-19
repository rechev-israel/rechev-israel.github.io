/* =====================================================================
   il.cutzz · קהילה: סטוריז, לוק השבוע, סקרי סגנון וגלריית הקהילה
   התוכן מגיע רק ממה שבעל המספרה פרסם במערכת הניהול. אין תוכן לדוגמה:
   כשאין כלום — האזור פשוט לא מוצג. תמונות לקוחות — רק בהסכמתם.
   ===================================================================== */
(function () {
  "use strict";
  var BASE = "https://castel-studio-delta.vercel.app/api/public";
  var sec = document.getElementById("community");
  if (!sec) return;
  var VOTER = "castel.voter", VOTES = "castel.votes", DEV = "castel.booking.device";
  var he = function () { return document.documentElement.lang !== "en"; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var T = {
    he: { stories: "סטוריז", look: "לוק השבוע", poll: "מה הסגנון הבא?", votes: "{n} הצבעות", voted: "תודה! ההצבעה נשמרה ✓", change: "אפשר לשנות את הבחירה", gallery: "מהקהילה", report: "דיווח", reportQ: "לדווח על התוכן הזה? הוא ייבדק על ידי המספרה.", reported: "תודה, הדיווח התקבל.", close: "סגירה", next: "הבא", prev: "הקודם", err: "משהו השתבש. נסו שוב.", book: "אני רוצה את הלוק הזה" },
    en: { stories: "Stories", look: "Look of the week", poll: "Which style is next?", votes: "{n} votes", voted: "Thanks! Your vote was saved ✓", change: "You can change your choice", gallery: "From the community", report: "Report", reportQ: "Report this content? The shop will review it.", reported: "Thanks, the report was received.", close: "Close", next: "Next", prev: "Previous", err: "Something went wrong. Please try again.", book: "I want this look" }
  };
  var L = function () { return T[he() ? "he" : "en"]; };
  var media = function (p) { return BASE + "/community/media?id=" + encodeURIComponent(p.id) + "&v=" + p.v; };
  var cap = function (p) { return he() ? p.caption.he : p.caption.en; };
  function clientId() {
    var v = read(VOTER);
    if (!v || !/^[\w-]{8,64}$/.test(v)) { var a = new Uint8Array(16); crypto.getRandomValues(a); v = "v" + Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); store(VOTER, v); }
    return v;
  }
  function myVotes() { try { return JSON.parse(read(VOTES) || "{}"); } catch (e) { return {}; } }
  function toast(msg) { var t = document.createElement("div"); t.className = "cm-toast"; t.setAttribute("role", "status"); t.textContent = msg; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }

  var F = null;
  function mediaTag(p, cls) {
    return p.video ? '<video class="' + cls + '" src="' + media(p) + '" muted playsinline loop preload="metadata" aria-label="' + esc(cap(p) || p.style || "") + '"></video>'
      : '<img class="' + cls + '" src="' + media(p) + '" alt="' + esc(cap(p) || p.style || "il.cutzz") + '" loading="lazy" decoding="async">';
  }
  function render() {
    if (!F) return;
    var l = L(), h = "";
    var any = F.stories.length || F.community.length || F.lookOfWeek || F.polls.length;
    sec.hidden = !any; if (!any) return;
    if (F.stories.length) h += '<div class="cm-block"><h3 class="cm-h">' + l.stories + '</h3><div class="cm-rail" role="list">' + F.stories.map(function (p, i) {
      return '<button type="button" class="cm-story" role="listitem" data-story="' + i + '"><span class="cm-ring">' + mediaTag(p, "cm-thumb") + "</span><small>" + esc(p.style || cap(p) || "il.cutzz") + "</small></button>";
    }).join("") + "</div></div>";
    if (F.lookOfWeek) { var lw = F.lookOfWeek; h += '<div class="cm-block cm-look"><div class="cm-look-media">' + mediaTag(lw, "cm-look-img") + '</div><div class="cm-look-body"><span class="label en">Look of the week</span><h3>' + esc(lw.style || l.look) + "</h3>" + (cap(lw) ? "<p>" + esc(cap(lw)) + "</p>" : "") + '<a class="btn" href="/book/" data-book>' + l.book + "</a></div></div>"; }
    if (F.polls.length) {
      var mine = myVotes();
      h += F.polls.map(function (p) {
        var chosen = mine[p.id], q = he() ? p.question.he : p.question.en;
        return '<div class="cm-block cm-poll" data-poll="' + esc(p.id) + '"><h3 class="cm-h">' + esc(q || l.poll) + '</h3><div class="cm-opts">' + p.options.map(function (o) {
          var pct = p.total ? Math.round((o.votes / p.total) * 100) : 0;
          return '<button type="button" class="cm-opt' + (chosen === o.id ? " on" : "") + '" data-opt="' + esc(o.id) + '" aria-pressed="' + (chosen === o.id) + '"><span class="cm-bar" style="width:' + (chosen ? pct : 0) + '%"></span><span class="cm-ol">' + esc(he() ? o.he : o.en) + "</span>" + (chosen ? '<b class="cm-pct">' + pct + "%</b>" : "") + "</button>";
        }).join("") + '</div><p class="cm-meta">' + (chosen ? l.votes.replace("{n}", p.total) + " · " + l.change : "") + "</p></div>";
      }).join("");
    }
    if (F.community.length) h += '<div class="cm-block"><h3 class="cm-h">' + l.gallery + '</h3><div class="cm-grid">' + F.community.map(function (p) {
      return '<figure class="cm-item">' + mediaTag(p, "cm-img") + (p.style || cap(p) ? "<figcaption>" + esc(p.style || cap(p)) + "</figcaption>" : "") + '<button type="button" class="cm-rep" data-report="' + esc(p.id) + '" aria-label="' + l.report + '">⚑</button></figure>';
    }).join("") + "</div></div>";
    document.getElementById("cmBody").innerHTML = h;
    sec.querySelectorAll("video.cm-look-img, video.cm-img").forEach(function (v) { if (!reduce) v.play().catch(function () { /* autoplay blocked */ }); });
  }

  // ───── story viewer ─────
  function openStory(i) {
    var l = L(), list = F.stories, cur = i, timer = null;
    var box = document.createElement("div"); box.className = "cm-viewer"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", l.stories);
    document.body.appendChild(box); var prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    function close() { clearTimeout(timer); box.remove(); document.body.style.overflow = prev; document.removeEventListener("keydown", key); }
    function show() {
      clearTimeout(timer); var p = list[cur];
      box.innerHTML = '<div class="cm-bars">' + list.map(function (_, k) { return '<span class="' + (k < cur ? "done" : k === cur ? "now" : "") + '"><i></i></span>'; }).join("") + "</div>" +
        '<div class="cm-v-top"><span class="cm-v-brand">il.cutzz</span><button type="button" class="cm-v-x" data-vx aria-label="' + l.close + '">✕</button></div>' +
        (p.video ? '<video class="cm-v-media" src="' + media(p) + '" playsinline autoplay muted></video>' : '<img class="cm-v-media" src="' + media(p) + '" alt="' + esc(cap(p) || p.style || "") + '">') +
        '<button type="button" class="cm-v-nav prev" data-vp aria-label="' + l.prev + '"></button><button type="button" class="cm-v-nav next" data-vn aria-label="' + l.next + '"></button>' +
        '<div class="cm-v-cap">' + (p.style ? "<b>" + esc(p.style) + "</b>" : "") + (cap(p) ? "<p>" + esc(cap(p)) + "</p>" : "") + '<div class="cm-v-act"><a class="btn" href="/book/" data-book>' + l.book + '</a><button type="button" class="cm-v-rep" data-report="' + esc(p.id) + '">⚑ ' + l.report + "</button></div></div>";
      var v = box.querySelector("video");
      var dur = v ? 15000 : 6000;
      var bar = box.querySelector(".cm-bars .now i"); if (bar && !reduce) { bar.style.transitionDuration = dur + "ms"; requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = "100%"; }); }); }
      if (v) v.addEventListener("ended", step);
      if (!reduce) timer = setTimeout(step, dur);
    }
    function step() { if (cur < list.length - 1) { cur++; show(); } else close(); }
    function back() { if (cur > 0) { cur--; show(); } }
    function key(e) { if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") (he() ? step : back)(); else if (e.key === "ArrowRight") (he() ? back : step)(); }
    document.addEventListener("keydown", key);
    box.addEventListener("click", function (e) {
      if (e.target.closest("[data-vx]")) close();
      else if (e.target.closest("[data-vn]")) step();
      else if (e.target.closest("[data-vp]")) back();
      else if (e.target.closest("[data-report]")) { clearTimeout(timer); report(e.target.closest("[data-report]").dataset.report); }
    });
    show();
  }

  function report(id) {
    var l = L(); if (!confirm(l.reportQ)) return;
    fetch(BASE + "/community", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "report", postId: id, clientId: clientId() }) })
      .then(function (r) { toast(r.ok ? l.reported : l.err); }).catch(function () { toast(l.err); });
  }
  function vote(pollId, optId) {
    var l = L(), dev = read(DEV);
    var req = dev && /^[A-Za-z0-9_-]{30,64}$/.test(dev)
      ? fetch(BASE + "/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "poll.vote", device: dev, pollId: pollId, optionId: optId }) })
      : fetch(BASE + "/community", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "vote", pollId: pollId, optionId: optId, clientId: clientId() }) });
    req.then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.poll) throw new Error("x"); return d.poll; }); }).then(function (poll) {
      var m = myVotes(); m[pollId] = optId; store(VOTES, JSON.stringify(m));
      F.polls = F.polls.map(function (p) { return p.id === poll.id ? poll : p; }); render(); toast(l.voted);
    }).catch(function () { toast(l.err); });
  }

  sec.addEventListener("click", function (e) {
    var s = e.target.closest("[data-story]"); if (s) return openStory(Number(s.dataset.story));
    var o = e.target.closest("[data-opt]"); if (o) return vote(o.closest("[data-poll]").dataset.poll, o.dataset.opt);
    var r = e.target.closest("[data-report]"); if (r) return report(r.dataset.report);
  });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  fetch(BASE + "/community").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !Array.isArray(d.stories)) return;
    F = d; render();
  }).catch(function () { /* stays hidden */ });
})();
