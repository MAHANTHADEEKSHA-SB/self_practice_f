/* Terminal desk: function bar, light desk, sticky offsets, live context panel. */
(function () {
  "use strict";
  var T = window.AXI_TERM || { routes: {} };
  var root = document.documentElement;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---- light / dark desk ---- */
  var deskBtn = $("desk");
  function setDesk(light, save) {
    if (light) root.setAttribute("data-desk", "light"); else root.removeAttribute("data-desk");
    if (deskBtn) deskBtn.setAttribute("aria-pressed", light ? "true" : "false");
    if (save) { try { localStorage.setItem("axi-desk", light ? "light" : "dark"); } catch (e) { /* storage unavailable */ } }
  }
  setDesk(root.getAttribute("data-desk") === "light", false);
  if (deskBtn) deskBtn.addEventListener("click", function () { setDesk(root.getAttribute("data-desk") !== "light", true); });

  /* ---- sticky offset = height of the section tabs ---- */
  var toc = document.querySelector("nav.toc");
  function measure() { if (toc) root.style.setProperty("--toc-h", toc.offsetHeight + "px"); }
  measure();
  var mt; window.addEventListener("resize", function () { clearTimeout(mt); mt = setTimeout(measure, 120); });

  /* ---- sections of this page ---- */
  var secs = toc ? Array.prototype.map.call(toc.querySelectorAll("a[href^='#']"), function (a, i) {
    var b = a.querySelector("b");
    return {
      id: a.getAttribute("href").slice(1),
      num: b ? b.textContent.trim() : String(i + 1),
      label: a.textContent.replace(/^\s*\d+\s*/, "").replace(/\s+/g, " ").trim().toUpperCase()
    };
  }) : [];
  var ALIAS = { WAVE: "live", WAVES: "live", LIVE: "live", QUIZ: "quiz", TEST: "quiz", REFS: "refs", INDEX: "refs", REF: "refs", WHY: "why", RULES: "rationale", VERIFY: "verify", MAP: "map", NOTES: "notes" };

  /* ---- function bar ---- */
  var form = $("fn"), inp = $("fn-in"), msg = $("fn-msg"), help = $("help");
  var timer;
  function say(text, good) {
    if (!msg) return;
    msg.textContent = text; msg.className = "msg" + (good ? " good" : "");
    clearTimeout(timer); timer = setTimeout(function () { msg.textContent = ""; }, 4500);
  }
  function jump(id) {
    var el = document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ block: "start" });
    return true;
  }
  function run(raw) {
    var c = String(raw || "").trim().toUpperCase().replace(/\s+/g, " ").replace(/\s*<?GO>?$/, "");
    if (!c) return;
    if (c === "HELP" || c === "?") { if (help) { help.hidden = !help.hidden; say(help.hidden ? "HELP CLOSED" : "HELP OPEN", true); } return; }
    if (c === "LIGHT" || c === "DARK") { setDesk(c === "LIGHT", true); say(c + " DESK", true); return; }
    if (c === "TOP") { window.scrollTo(0, 0); return; }
    if (c === "MMU" || c === "UNTRANSLATED") c = "DVM";
    if (c === T.mn) { window.scrollTo(0, 0); say(c + " · THIS PAGE", true); return; }
    if (T.routes[c]) { say("LOADING " + c, true); window.location.href = T.routes[c]; return; }
    var hit = null, n = c.replace(/^S/, "");
    if (/^\d+$/.test(n)) secs.forEach(function (s) { if (s.num === String(+n)) hit = s.id; });
    if (!hit && ALIAS[c] && document.getElementById(ALIAS[c])) hit = ALIAS[c];
    if (!hit) secs.forEach(function (s) { if (!hit && (s.id.toUpperCase() === c || s.label.indexOf(c) === 0)) hit = s.id; });
    if (!hit) secs.forEach(function (s) { if (!hit && c.length > 2 && s.label.indexOf(c) >= 0) hit = s.id; });
    if (hit && jump(hit)) { say("→ " + c, true); return; }
    say("UNKNOWN FUNCTION: " + c + " · TYPE HELP");
  }
  if (form && inp) {
    form.addEventListener("submit", function (e) { e.preventDefault(); run(inp.value); inp.value = ""; });
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape") { inp.value = ""; inp.blur(); if (help) help.hidden = true; } });
    document.addEventListener("keydown", function (e) {
      var t = e.target, tag = t && t.tagName;
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT" && !(t && t.isContentEditable)) {
        e.preventDefault(); inp.focus();
      }
    });
  }

  /* ---- context panel ---- */
  var kv = $("ctx-kv");
  if (!kv) return;
  function count(sel) { return document.querySelectorAll(sel).length; }
  var rows = [["CODE", T.mn || ""], ["CHAPTERS", T.ch || ""]];
  if (T.mn === "HUB") {
    rows.push(["PUBLISHED", T.published + " / " + T.total]);
    if (count("#notes .card")) rows.push(["SPEC NOTES", count("#notes .card")]);
    if (count("#tbody-topics tr")) rows.push(["TOPICS", count("#tbody-topics tr")]);
  } else {
    rows.push(["SECTIONS", secs.length]);
    if (count("#sigbody tr")) rows.push(["SIGNALS", count("#sigbody tr")]);
    if (count("#tabs .tab")) rows.push(["SCENARIOS", count("#tabs .tab")]);
    if (count(".wcard")) rows.push(["RULE CARDS", count(".wcard")]);
    if (count("#quiz details")) rows.push(["QUESTIONS", count("#quiz details")]);
  }
  rows.push(["READING", "—", "read"]);
  if ($("cyc")) rows.push(["WAVEFORM", "—", "wave"]);
  kv.innerHTML = rows.map(function (r) {
    return "<dt>" + esc(r[0]) + "</dt><dd" + (r[2] ? " class=\"live\" id=\"kv-" + r[2] + "\"" : "") + ">" + esc(r[1]) + "</dd>";
  }).join("");

  var readEl = $("kv-read");
  if (readEl && secs.length && window.IntersectionObserver) {
    var byId = {}; secs.forEach(function (s) { byId[s.id] = s; });
    var readObs = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var s = byId[e.target.id];
        if (s) readEl.textContent = (s.num.length < 2 ? "0" : "") + s.num + " · " + s.label;
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    secs.forEach(function (s) { var el = document.getElementById(s.id); if (el) readObs.observe(el); });
  }

  var waveEl = $("kv-wave"), cyc = $("cyc");
  if (waveEl && cyc) {
    var upd = function () {
      var tab = document.querySelector("#tabs [aria-selected='true']");
      waveEl.textContent = (tab ? tab.textContent.trim() + " · " : "") + cyc.textContent.trim();
    };
    upd();
    var waveObs = new MutationObserver(upd);
    waveObs.observe(cyc, { childList: true, characterData: true, subtree: true });
  }
})();
