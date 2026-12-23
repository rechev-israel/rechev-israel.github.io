/* il.cutzz AI Mirror. The photo goes to our own server only after consent, is processed once and is not stored.
   If image generation is not connected the page says so: there is never a fake result. */
(function () {
  "use strict";
  var root = document.getElementById("main") || document.querySelector("main"); if (!root) return;
  var API = "https://castel-studio-delta.vercel.app/api/public", KEY = "castel.mirrorKey", JOB = "castel.mirrorJob";
  var he = function () { return document.documentElement.lang !== "en"; }, L = function (h, e) { return he() ? h : e; };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  // key, Hebrew, English, hair length, texture, look, upkeep (used only to recommend; the visitor always decides)
  var STYLES = [
    ["low-fade", "פייד נמוך", "Low Fade", "sml", "swc", "clean classic", "3-5"], ["mid-fade", "פייד בינוני", "Mid Fade", "sm", "swc", "clean modern", "2-3 3-5"], ["high-fade", "פייד גבוה", "High Fade", "sm", "swc", "bold modern", "2-3"],
    ["skin-fade", "סקין פייד", "Skin Fade", "sm", "swc", "bold clean", "2-3"], ["taper-fade", "טייפר", "Taper Fade", "ml", "swc", "classic clean", "3-5 6+"], ["buzz-cut", "באז קאט", "Buzz Cut", "sml", "swc", "clean bold", "2-3"],
    ["french-crop", "פרנץ׳ קרופ", "French Crop", "sm", "sw", "modern clean", "2-3 3-5"], ["textured-crop", "קרופ טקסטורה", "Textured Crop", "sm", "sw", "modern", "3-5"], ["mullet", "מולט", "Mullet", "l", "swc", "bold modern", "6+ 3-5"],
    ["burst-fade", "ברסט פייד", "Burst Fade", "ml", "wc", "bold modern", "2-3"], ["hair-design", "פנסים", "Hair Design", "s", "swc", "bold", "2-3"], ["curly-taper", "טייפר לשיער מתולתל", "Curly Taper", "ml", "c", "classic modern", "3-5 6+"]
  ];
  var Q = [["len", L2("אורך השיער בתמונה", "Hair length in the photo"), [["s", "קצר", "Short"], ["m", "בינוני", "Medium"], ["l", "ארוך", "Long"]]], ["tex", L2("סוג השיער", "Hair type"), [["s", "חלק", "Straight"], ["w", "גלי", "Wavy"], ["c", "מתולתל", "Curly"]]],
    ["vibe", L2("איזה סגנון אתם אוהבים?", "Which look do you like?"), [["clean", "נקי", "Clean"], ["classic", "קלאסי", "Classic"], ["modern", "מודרני", "Modern"], ["bold", "נועז", "Bold"]]], ["up", L2("כל כמה זמן מסתפרים?", "How often do you get a cut?"), [["2-3", "2 עד 3 שבועות", "2-3 weeks"], ["3-5", "3 עד 5 שבועות", "3-5 weeks"], ["6+", "פחות מזה", "Less often"]]]];
  function L2(h, e) { return [h, e]; }
  var S = { on: null, img: "", ans: {}, style: "", ok: false, adult: false, busy: false, err: "", result: "", job: "", cut: 50, limits: {}, looks: [] };
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  function key() { var k = read(KEY); if (k && /^[A-Za-z0-9_-]{32,64}$/.test(k)) return k; var a = crypto.getRandomValues(new Uint8Array(24)); k = Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); store(KEY, k); S.key = k; return k; }
  function api(body) { return fetch(API + "/mirror", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ key: S.key || key() }, body)) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || "server"); return d; }); }); }
  function score(s) { var a = S.ans, n = 0; if (a.len && s[3].indexOf(a.len) < 0) return -1; if (a.tex && s[4].indexOf(a.tex) < 0) return -1; n += a.vibe && s[5].indexOf(a.vibe) >= 0 ? 2 : 0; n += a.up && s[6].indexOf(a.up) >= 0 ? 1 : 0; if (a.tex === "c" && s[0] === "curly-taper") n += 1; return n; }
  function sorted() { if (Object.keys(S.ans).length < 2) return STYLES.map(function (s) { return { s: s, rec: false }; }); var r = STYLES.map(function (s) { return { s: s, n: score(s) }; }).sort(function (a, b) { return b.n - a.n; }); return r.map(function (x, i) { return { s: x.s, rec: i < 3 && x.n > 0 }; }); }
  function name(k) { var s = STYLES.filter(function (x) { return x[0] === k; })[0]; return s ? L(s[1], s[2]) : ""; }
  var ERR = { visitor_limit: ["הגעתם למספר ההדמיות היומי. אפשר לנסות שוב מחר.", "You reached today's limit. Try again tomorrow."], shop_limit: ["נגמרו ההדמיות להיום. אפשר לנסות מחר.", "No previews left today. Try tomorrow."], unavailable: ["מראת ה-AI לא פעילה כרגע.", "The AI Mirror is not available right now."], bad_image: ["לא הצלחנו לקרוא את התמונה. נסו תמונה אחרת.", "We couldn't read this photo. Try another."], too_large: ["התמונה גדולה מדי.", "The photo is too large."], rate_limited: ["יותר מדי ניסיונות. חכו דקה.", "Too many attempts. Wait a minute."], failed: ["ההדמיה לא הצליחה הפעם, והיא לא נספרת לכם. נסו שוב או תמונה ברורה יותר.", "The preview failed and does not count. Try again or use a clearer photo."] };
  function err(c) { var m = ERR[c] || ["משהו השתבש. נסו שוב.", "Something went wrong. Try again."]; return L(m[0], m[1]); }
  function head() { return "<h1>" + L("מראת AI", "AI Mirror") + '</h1><p class="lead">' + L("מעלים תמונה, בוחרים תספורת ורואים הדמיה עליכם. זו הדמיה בלבד: התוצאה בכיסא תלויה בשיער ובמבנה הראש.", "Upload a photo, choose a cut and see a preview on you. It is a simulation only: the real result depends on your hair and head shape.") + "</p>"; }

  function render() {
    document.querySelectorAll("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String((b.dataset.lang === "he") === he())); });
    root.classList.add("mr");
    if (S.on === null) { root.innerHTML = head() + '<p role="status">' + L("טוען…", "Loading…") + "</p>"; return; }
    if (!S.on) { root.innerHTML = head() + '<p role="status">' + L("המראה עוד לא פתוחה. בינתיים אפשר למצוא תספורת בשאלון הקצר או בגלריה.", "The mirror isn't open yet. Meanwhile, find your cut with the short quiz or in the gallery.") + '</p><p style="display:flex;gap:10px;flex-wrap:wrap"><a class="bp-btn" href="/style/">' + L("לשאלון ההתאמה", "Take the quiz") + '</a><a class="bp-btn ghost" href="/#gallery">' + L("לגלריה", "Gallery") + "</a></p>"; return; }
    var pane;
    if (S.result && S.img) pane = '<div class="mr-pane mr-ba" style="--cut:' + S.cut + '%"><img src="' + S.img + '" alt="' + L("לפני", "Before") + '"><img class="after" src="' + S.result + '" alt="' + L("הדמיה אחרי", "Simulated after") + '"><span class="line"></span><span class="mr-tag">' + L("הדמיית AI", "AI simulation") + '</span><input type="range" min="0" max="100" value="' + S.cut + '" aria-label="' + L("השוואה לפני ואחרי", "Compare before and after") + '"></div>';
    else if (S.result) pane = '<div class="mr-pane"><img src="' + S.result + '" alt="' + L("הדמיה", "Simulation") + '"><span class="mr-tag">' + L("הדמיית AI", "AI simulation") + "</span></div>";
    else if (S.img) pane = '<div class="mr-pane"><img src="' + S.img + '" alt="' + L("התמונה שלך", "Your photo") + '">' + (S.busy ? '<div class="mr-busy" role="status"><i></i><span>' + L("מכינים את ההדמיה. זה לוקח עד דקה.", "Creating your preview. Up to a minute.") + "</span></div>" : "") + "</div>";
    else pane = '<div class="mr-pane"><div class="pick"><label class="bp-btn">' + L("לצלם עכשיו", "Take a photo") + '<input type="file" accept="image/*" capture="user" data-file hidden></label><label class="bp-btn ghost">' + L("לבחור תמונה", "Choose a photo") + '<input type="file" accept="image/*" data-file hidden></label><span class="mr-note">' + L("פנים קדימה, אור טוב, בלי כובע. רק תמונה שלך.", "Face forward, good light, no hat. Only a photo of yourself.") + "</span></div></div>";
    var side;
    if (S.result) side = "<h2>" + esc(name(S.style)) + '</h2><div class="mr-act"><button type="button" class="bp-btn" data-a="book">' + L("לקבוע תור לתספורת הזו", "Book this cut") + '</button><button type="button" class="bp-btn ghost" data-a="save">' + L("לשמור כסגנון שלי", "Save as my style") + '</button><button type="button" class="bp-btn ghost" data-a="share">' + L("שיתוף או הורדה", "Share or download") + '</button><button type="button" class="bp-btn ghost" data-a="again">' + L("לנסות סגנון אחר", "Try another style") + '</button><button type="button" class="bp-link" data-a="delete">' + L("למחוק את ההדמיה עכשיו", "Delete the preview now") + '</button></div><p class="mr-note" role="status">' + L("ההדמיה נמחקת לבד אחרי " + S.limits.keepHours + " שעות. התמונה המקורית לא נשמרה אצלנו.", "The preview is deleted automatically after " + S.limits.keepHours + " hours. Your original photo was not stored.") + "</p>";
    else side = Q.map(function (q) { return "<fieldset><legend>" + L(q[1][0], q[1][1]) + '</legend><div class="mr-chips">' + q[2].map(function (o) { return '<button type="button" data-q="' + q[0] + '" data-v="' + o[0] + '" aria-pressed="' + (S.ans[q[0]] === o[0]) + '">' + L(o[1], o[2]) + "</button>"; }).join("") + "</div></fieldset>"; }).join("") +
      "<fieldset><legend>" + L("איזו תספורת לראות?", "Which cut?") + '</legend><div class="mr-chips">' + sorted().map(function (x) { return '<button type="button" data-style="' + x.s[0] + '" aria-pressed="' + (S.style === x.s[0]) + '">' + L(x.s[1], x.s[2]) + (x.rec ? "<small>★ " + L("מתאים לכם", "For you") + "</small>" : "") + "</button>"; }).join("") + "</div></fieldset>" +
      '<label class="mr-ck"><input type="checkbox" data-c="ok"' + (S.ok ? " checked" : "") + "><span>" + L('אני מסכים/ה שהתמונה תישלח לשירות AI חיצוני רק כדי ליצור את ההדמיה. לא לשיווק. <a href="/privacy/#mirror">פרטים</a>', 'I agree that my photo is sent to an external AI service only to create this preview. Not for marketing. <a href="/privacy/#mirror">Details</a>') + '</span></label><label class="mr-ck"><input type="checkbox" data-c="adult"' + (S.adult ? " checked" : "") + "><span>" + L("זו תמונה שלי, ואני בן/בת 18 ומעלה.", "This is a photo of me and I am 18 or older.") + "</span></label>" +
      '<div class="mr-act"><button type="button" class="bp-btn" data-a="go"' + (S.busy ? " disabled" : "") + ">" + (S.busy ? L("מכינים…", "Working…") : L("להראות לי", "Show me")) + "</button>" + (S.img && !S.busy ? '<button type="button" class="bp-link" data-a="reset">' + L("להחליף תמונה", "Change photo") + "</button>" : "") + '</div><p class="mr-note' + (S.err ? " mr-err" : "") + '" role="status" aria-live="polite">' + (S.err ? esc(S.err) : L("עד " + S.limits.perVisitor + " הדמיות ביום.", "Up to " + S.limits.perVisitor + " previews a day.")) + "</p>";
    root.innerHTML = head() + '<div class="mr-grid">' + pane + '<div class="mr-side">' + side + "</div></div>";
  }
  function load(f) { // re-drawn in the browser: smaller, and without location data
    var u = URL.createObjectURL(f), i = new Image();
    i.onload = function () { var k = Math.min(1, 1400 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); S.img = c.toDataURL("image/jpeg", 0.88); S.err = ""; render(); };
    i.onerror = function () { S.err = err("bad_image"); render(); }; i.src = u;
  }
  function poll(id, n) {
    api({ action: "status", id: id }).then(function (d) {
      if (S.job !== id) return;
      if (d.status === "succeeded" && d.image) { S.busy = false; S.result = d.image; S.style = d.style; S.cut = 50; render(); return; }
      if (d.status !== "processing" || n > 45) throw new Error("failed");
      setTimeout(function () { poll(id, n + 1); }, 2000);
    }).catch(function (e) { if (S.job !== id) return; S.busy = false; S.job = ""; store(JOB, null); S.err = err(e.message === "not_found" ? "failed" : e.message); render(); });
  }
  function go() {
    if (!S.img) { S.err = L("קודם מוסיפים תמונה.", "Add a photo first."); return render(); }
    if (!S.style) { S.err = L("בחרו תספורת.", "Choose a cut."); return render(); }
    if (!S.ok || !S.adult) { S.err = L("צריך לסמן את שני האישורים.", "Please tick both confirmations."); return render(); }
    S.busy = true; S.err = ""; render();
    api({ action: "start", style: S.style, image: S.img, consent: true, adult: true }).then(function (d) { S.job = d.id; store(JOB, d.id); poll(d.id, 0); }).catch(function (e) { S.busy = false; S.err = err(e.message); render(); });
  }
  root.addEventListener("change", function (e) { var t = e.target; if (t.hasAttribute("data-file") && t.files[0]) load(t.files[0]); else if (t.dataset.c) S[t.dataset.c] = t.checked; });
  root.addEventListener("input", function (e) { if (e.target.type === "range") { S.cut = +e.target.value; e.target.closest(".mr-ba").style.setProperty("--cut", S.cut + "%"); } });
  root.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b || S.busy) return;
    if (b.dataset.q) { S.ans[b.dataset.q] = S.ans[b.dataset.q] === b.dataset.v ? undefined : b.dataset.v; if (!S.ans[b.dataset.q]) delete S.ans[b.dataset.q]; return render(); }
    if (b.dataset.style) { S.style = b.dataset.style; S.err = ""; return render(); }
    var a = b.dataset.a, st = STYLES.filter(function (x) { return x[0] === S.style; })[0];
    if (a === "go") go();
    else if (a === "reset") { S.img = ""; render(); }
    else if (a === "again") { S.result = ""; S.job = ""; render(); }
    else if (a === "delete") api({ action: "delete" }).then(function () { S.result = ""; S.img = ""; S.job = ""; store(JOB, null); S.err = L("ההדמיה נמחקה.", "Deleted."); render(); }).catch(function (x) { b.textContent = err(x.message); });
    else if (a === "save" || a === "book") {
      store("castel.pendingStyle", JSON.stringify({ style: st[1] + " (" + st[2] + ")", until: Date.now() + 14 * 864e5 }));
      if (a === "book") { var lk = S.looks.filter(function (x) { return x.en === st[2] || x.he === st[1]; })[0]; location.href = "/book/" + (lk ? "?look=" + encodeURIComponent(lk.id) + (lk.service ? "&service=" + encodeURIComponent(lk.service.id) : "") : ""); return; }
      var dv = read("castel.booking.device"); if (dv) fetch(API + "/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "hair.addStyle", device: dv, style: st[2] }) }).catch(function () { /* kept on the device */ });
      b.textContent = L("נשמר ✓ הסגנון יצורף לתור הבא", "Saved ✓ Added to your next booking"); b.disabled = true;
    } else if (a === "share") fetch(S.result).then(function (r) { return r.blob(); }).then(function (bl) {
      var f = new File([bl], "il-cutzz-simulation.jpg", { type: bl.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: L("הדמיית תספורת · il.cutzz", "Haircut simulation · il.cutzz") }).catch(function () { /* cancelled */ });
      var x = document.createElement("a"); x.href = URL.createObjectURL(bl); x.download = f.name; x.click();
    });
  });
  document.querySelectorAll("[data-lang]").forEach(function (b) { b.addEventListener("click", function () { var l = b.dataset.lang; document.documentElement.lang = l; document.documentElement.dir = l === "he" ? "rtl" : "ltr"; store("castel-lang", l); render(); }); });
  render();
  fetch(API + "/site", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
    S.on = !!(d.mirror && d.mirror.on); S.limits = d.mirror || {}; S.looks = d.looks || []; render();
    var j = S.on && read(JOB); if (j) { S.job = j; api({ action: "status", id: j }).then(function (x) { if (x.status === "succeeded" && x.image) { S.result = x.image; S.style = x.style; render(); } else S.job = ""; }).catch(function () { S.job = ""; store(JOB, null); }); }
  }).catch(function () { S.on = false; render(); });
})();
