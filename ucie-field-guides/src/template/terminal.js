/* Terminal desk behaviour: section tabs, function bar, light desk, read status,
   function directory progress and the context / interpretation panel. */
(function () {
  "use strict";
  var T = window.TERM || {};
  var root = document.documentElement, body = document.body;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function pad(n) { n = String(n); return n.length < 2 ? "0" + n : n; }
  function store(k, v) {
    try {
      if (v === undefined) return window.localStorage.getItem(k);
      window.localStorage.setItem(k, v);
    } catch (e) { /* storage unavailable (private mode, sandbox): features degrade quietly */ }
    return null;
  }
  function toTop() { try { window.scrollTo({ top: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, 0); } }

  /* ---------- light desk ---------- */
  var deskBtn = $("desk");
  function setDesk(light, save) {
    if (light) root.setAttribute("data-desk", "light"); else root.removeAttribute("data-desk");
    if (deskBtn) { deskBtn.setAttribute("aria-pressed", light ? "true" : "false"); deskBtn.textContent = light ? "DARK DESK" : "LIGHT DESK"; }
    if (save) store("ucie-desk", light ? "light" : "dark");
  }
  setDesk(root.getAttribute("data-desk") === "light", false);
  if (deskBtn) deskBtn.addEventListener("click", function () { setDesk(root.getAttribute("data-desk") !== "light", true); });

  /* ---------- sticky bar heights ---------- */
  var tbar = document.querySelector(".tbar"), toc = document.querySelector("nav.toc");
  function measure() {
    if (tbar) body.style.setProperty("--tbar-h", tbar.offsetHeight + "px");
    if (toc) body.style.setProperty("--toc-h", toc.offsetHeight + "px");
    root.style.setProperty("--tbar-h", (tbar ? tbar.offsetHeight : 0) + "px");
    root.style.setProperty("--toc-h", (toc ? toc.offsetHeight : 0) + "px");
  }

  /* ---------- sections become tabs ---------- */
  var main = document.querySelector("main");
  var secs = main ? Array.prototype.filter.call(main.children, function (c) { return c.tagName === "SECTION" && c.id; }) : [];
  var short = {};
  if (toc) Array.prototype.forEach.call(toc.querySelectorAll("a[href^='#']"), function (a) {
    short[a.getAttribute("href").slice(1)] = a.textContent.replace(/^\s*\d+\s*·\s*/, "").replace(/\s+/g, " ").trim();
  });
  var byId = {};
  secs.forEach(function (s, i) {
    var h = s.querySelector("h2"), txt = h ? h.textContent.replace(/\s+/g, " ").trim() : s.id;
    var m = txt.match(/^(\d+)\s*·\s*(.*)$/);
    s._num = m ? m[1] : String(i);
    s._title = m ? m[2] : txt;
    s._short = (short[s.id] || s._title).toUpperCase();
    if (h && m) h.innerHTML = '<span class="sn">' + pad(s._num) + " /</span>" + h.innerHTML.replace(/^\s*\d+\s*·\s*/, "");
    byId[s.id] = s;
  });
  if (toc && secs.length) {
    var w = toc.querySelector(".wrap") || toc;
    w.innerHTML = secs.map(function (s) {
      return '<a href="#' + esc(s.id) + '" data-sec="' + esc(s.id) + '"><b>' + esc(s._num) + "</b>" + esc(s._short) + "</a>";
    }).join("");
    toc.setAttribute("aria-label", "Section tabs");
  }
  secs.forEach(function (s, i) {
    var wrap = s.querySelector(".wrap") || s, prev = secs[i - 1], next = secs[i + 1];
    var nav = document.createElement("div");
    nav.className = "tnext";
    nav.innerHTML = (prev ? '<a href="#' + esc(prev.id) + '">← <b>' + pad(prev._num) + "</b> " + esc(prev._short) + "</a>" : "<span></span>") +
      (next ? '<a href="#' + esc(next.id) + '"><b>' + pad(next._num) + "</b> " + esc(next._short) + " →</a>" : "<span></span>");
    wrap.appendChild(nav);
  });

  /* ---------- read status ---------- */
  var RKEY = "ucie-read:" + (T.slug || "page");
  var read = {};
  try { (JSON.parse(store(RKEY) || "[]") || []).forEach(function (id) { read[id] = 1; }); } catch (e) { read = {}; }
  store("ucie-total:" + (T.slug || "page"), String(secs.length));
  function readCount() { return secs.filter(function (s) { return read[s.id]; }).length; }
  function markRead(id) {
    if (!byId[id] || read[id]) return;
    read[id] = 1;
    store(RKEY, JSON.stringify(Object.keys(read)));
    paintTabs(); paintCtx(); paintDir();
  }
  function paintTabs() {
    if (!toc) return;
    Array.prototype.forEach.call(toc.querySelectorAll("a[data-sec]"), function (a) {
      var id = a.getAttribute("data-sec");
      a.classList.toggle("read", !!read[id]);
      a.setAttribute("aria-current", cur && cur.id === id ? "true" : "false");
    });
  }
  function paintDir() {
    Array.prototype.forEach.call(document.querySelectorAll(".tdir a.di[data-slug]"), function (a) {
      var slug = a.getAttribute("data-slug"), n = 0, tot = +(store("ucie-total:" + slug) || 0);
      try { n = (JSON.parse(store("ucie-read:" + slug) || "[]") || []).length; } catch (e) { n = 0; }
      var dp = a.querySelector(".dp");
      if (dp) dp.textContent = n && tot ? Math.min(n, tot) + "/" + tot : "";
    });
  }

  /* ---------- showing a tab ---------- */
  var cur = null, readTimer = null, tabbed = true, listeners = [];
  var introSec = byId.why || secs.filter(function (s) { return s.id !== "blockmap"; })[0] || secs[0];
  body.classList.add("tabbed");
  function show(id, scrollEl) {
    var s = byId[id] || secs[0];
    if (!s) return;
    cur = s;
    secs.forEach(function (x) { x.classList.toggle("on", x === s); });
    body.classList.toggle("intro", s === introSec);
    paintTabs(); paintCtx();
    var a = toc && toc.querySelector('a[data-sec="' + s.id + '"]');
    if (a && a.scrollIntoView && tabbed) { try { a.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) { /* old browsers */ } }
    clearTimeout(readTimer);
    readTimer = setTimeout(function () { markRead(s.id); }, 2500);
    listeners.forEach(function (fn) { fn(s.id); });
    if (tabbed) {
      if (scrollEl && scrollEl !== s) scrollEl.scrollIntoView({ block: "start" });
      else toTop();
    } else if (scrollEl) scrollEl.scrollIntoView({ block: "start" });
  }
  function route(hash) {
    var id = decodeURIComponent((hash || "").replace(/^#/, ""));
    var el = id ? $(id) : null;
    var sec = el && el.closest ? el.closest("main > section") : null;
    if (sec && byId[sec.id]) show(sec.id, el === sec && !tabbed ? sec : (el !== sec ? el : null));
    else if (!cur) show(secs[0] && secs[0].id);
  }
  window.addEventListener("hashchange", function () { route(location.hash); });
  window.addEventListener("popstate", function () { route(location.hash); });
  /* in-page links switch tabs without the browser's own jump */
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    var href = a.getAttribute("href"), el = href.length > 1 ? $(decodeURIComponent(href.slice(1))) : null;
    if (!el || !el.closest || !el.closest("main > section")) return;
    ev.preventDefault();
    if (location.hash !== href) { try { history.pushState(null, "", href); } catch (e) { location.hash = href; return; } }
    route(href);
  });

  var allBtn = $("readall");
  function setTabbed(on) {
    tabbed = on;
    body.classList.toggle("tabbed", on);
    if (allBtn) { allBtn.setAttribute("aria-pressed", on ? "false" : "true"); allBtn.textContent = on ? "READ ALL" : "TABS"; }
    listeners.forEach(function (fn) { fn(cur && cur.id); });
    if (!on && cur) cur.scrollIntoView({ block: "start" });
    if (on && cur) show(cur.id);
  }
  if (allBtn) allBtn.addEventListener("click", function () { setTabbed(!tabbed); });
  if (window.IntersectionObserver && secs.length) {
    var seen = {};
    var io = new IntersectionObserver(function (es) {
      if (tabbed) return;
      es.forEach(function (e) {
        var id = e.target.id;
        if (e.isIntersecting) {
          cur = byId[id]; paintTabs(); paintCtx();
          seen[id] = setTimeout(function () { markRead(id); }, 2500);
        } else { clearTimeout(seen[id]); }
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    secs.forEach(function (s) { io.observe(s); });
  }

  /* ---------- context / interpretation panel ---------- */
  var kvTab = $("kv-tab"), kvStat = $("kv-status"), kvProg = $("kv-prog");
  function paintCtx() {
    if (kvTab && cur) kvTab.textContent = pad(cur._num) + " · " + cur._short;
    if (kvStat && cur) { var r = !!read[cur.id]; kvStat.textContent = r ? "READ" : "NOT READ"; kvStat.className = r ? "ok" : "no"; }
    if (kvProg) kvProg.textContent = readCount() + " / " + secs.length + " TABS";
  }
  var csel = $("csel"), tctx = document.querySelector(".tctx"), tctxIn = document.querySelector(".tctx-in");
  function openCtx(on) { body.classList.toggle("ctx-open", on); }
  var ctxBtn = $("ctx-open"), ctxClose = $("ctx-close");
  if (ctxBtn) ctxBtn.addEventListener("click", function () { openCtx(!body.classList.contains("ctx-open")); });
  if (ctxClose) ctxClose.addEventListener("click", function () { openCtx(false); });
  var KIND = { spec: "Spec", derived: "Derived", illus: "Illustrative", bg: "Background" };
  var picked = null;
  function unpick() { if (picked) { picked.classList.remove("picked"); picked = null; } }
  function clearSel() { unpick(); if (csel) { csel.hidden = true; csel.innerHTML = ""; } }
  function select(o) {
    if (!csel) return;
    var h = '<div class="acts" style="justify-content:space-between"><span class="ty t-' + esc(o.type) + '">' + esc(o.typeName || o.type) + '</span><button type="button" class="tbtn" data-x="close" aria-label="Clear selection" style="padding:1px 8px">×</button></div>';
    h += '<p class="st">' + esc(o.title) + "</p>";
    if (o.sub) h += '<p style="color:var(--muted);font-size:12.5px;margin:-4px 0 8px">' + esc(o.sub) + "</p>";
    if (o.what) h += "<p>" + esc(o.what) + "</p>";
    if (o.html) h += o.html;
    if (o.why) h += '<p class="sl">Why</p><p>' + esc(o.why) + "</p>";
    if (o.facts && o.facts.length) h += '<p class="sl">Key facts</p><ul>' + o.facts.map(function (f) { return "<li>" + esc(f) + "</li>"; }).join("") + "</ul>";
    if (o.ref) h += '<p class="src"><span class="kind ' + esc(o.tag || "spec") + '">' + esc(KIND[o.tag || "spec"]) + '</span><span class="ref">' + esc(o.ref) + "</span></p>";
    if (o.rel && o.rel.length) h += '<p class="sl">Connected</p><div class="rel">' + o.rel.map(function (r, i) { return '<button type="button" data-rel="' + i + '">' + esc(r.label) + "</button>"; }).join("") + "</div>";
    var acts = "";
    if (o.go && byId[o.go]) acts += '<a class="go" href="#' + esc(o.go) + '">Open tab ' + pad(byId[o.go]._num) + " · " + esc(byId[o.go]._short) + " →</a>";
    if (o.href) acts += '<a class="go" href="' + esc(o.href) + '">Open guide →</a>';
    if (acts) h += '<div class="acts">' + acts + "</div>";
    csel.innerHTML = h;
    csel.hidden = false;
    csel._rel = o.rel || [];
    if (tctxIn) tctxIn.scrollTop = 0;
    openCtx(true);
  }
  if (csel) csel.addEventListener("click", function (ev) {
    var b = ev.target.closest("button");
    if (!b) return;
    if (b.getAttribute("data-x") === "close") { clearSel(); if (topoApi) topoApi.clear(true); return; }
    var i = b.getAttribute("data-rel");
    if (i != null && csel._rel[+i]) csel._rel[+i].run();
  });
  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && csel && !csel.hidden && !(ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName))) { clearSel(); if (topoApi) topoApi.clear(true); openCtx(false); }
  });

  /* rule cards and signal rows are inspectable too */
  if (main) main.addEventListener("click", function (ev) {
    if (ev.target.closest("a, button, summary, input, select, label")) return;
    var card = ev.target.closest(".wcard");
    if (card) {
      unpick(); picked = card; card.classList.add("picked");
      var meta = card.querySelector(".meta"), rule = card.querySelector(".rule"), why = card.querySelector(".part p");
      var checks = card.querySelector(".checks ul");
      select({
        type: "rule", typeName: "Rule card", title: (card.querySelector("h3") || {}).textContent || "Rule",
        sub: meta ? meta.textContent.replace(/\s+/g, " ").trim() : "",
        what: rule ? rule.textContent.trim() : "", why: why && why !== rule ? why.textContent.trim() : "",
        html: checks ? '<p class="sl">Check it in the spec</p><ul class="ck">' + checks.innerHTML + "</ul>" : ""
      });
      return;
    }
    var tr = ev.target.closest("#sigbody tr");
    if (tr) {
      unpick(); picked = tr; tr.classList.add("picked");
      var th = Array.prototype.map.call(tr.closest("table").querySelectorAll("thead th"), function (x) { return x.textContent.trim(); });
      var td = Array.prototype.map.call(tr.children, function (x) { return x.textContent.replace(/\s+/g, " ").trim(); });
      select({
        type: "sig", typeName: "Signal", title: td[0],
        html: '<dl class="kv" style="margin-top:4px">' + td.slice(1).map(function (v, i) { return "<dt>" + esc(th[i + 1] || "") + '</dt><dd style="text-transform:none;color:var(--ink);text-align:left">' + esc(v) + "</dd>"; }).join("") + "</dl>"
      });
    }
  });

  /* ---------- block map ---------- */
  var topoApi = null, topoHost = $("tmap");
  if (topoHost && window.TOPO && window.UTopo) {
    topoApi = window.UTopo.render(topoHost, window.TOPO, {
      select: function (o) { unpick(); select(o); },
      clear: function () { clearSel(); }
    });
    listeners.push(function () { if (topoApi && topoHost.offsetParent) topoApi.refit(); });
  }

  /* ---------- function bar ---------- */
  var form = $("fn"), inp = $("fn-in"), msg = $("fn-msg"), help = $("help");
  var routes = {};
  (T.guides || []).forEach(function (g) {
    routes[g.code] = g.href;
    (g.aliases || []).forEach(function (a) { routes[a.toUpperCase()] = g.href; });
  });
  if (T.hub) { routes.HUB = T.hub; routes.HOME = T.hub; routes.GUIDES = T.hub; }
  var ALIAS = { MAP: "blockmap", TOPO: "blockmap", TOPOLOGY: "blockmap", BLOCK: "blockmap", WHY: "why", LIVE: "live", WAVE: "live", WAVES: "live", SCENARIOS: "live", QUIZ: "quiz", TEST: "quiz", REFS: "refs", REF: "refs", INDEX: "refs", RULES: "rationale", RULE: "rationale", VERIFY: "verify", NOTES: "notes", TOPICS: "topics", PATHS: "paths" };
  var mt;
  function say(text, good) {
    if (!msg) return;
    msg.textContent = text; msg.className = "fn-msg" + (good ? " good" : "");
    clearTimeout(mt); mt = setTimeout(function () { msg.textContent = ""; }, 4000);
  }
  function go(id) {
    var h = "#" + id;
    if (location.hash !== h) { try { history.pushState(null, "", h); } catch (e) { location.hash = h; return; } }
    route(h);
  }
  function step(d) {
    var i = secs.indexOf(cur), n = secs[i + d];
    if (n) go(n.id); else say(d > 0 ? "LAST TAB" : "FIRST TAB");
  }
  function run(raw) {
    var c = String(raw || "").trim().toUpperCase().replace(/\s+/g, " ").replace(/\s*<?GO>?$/, "");
    if (!c) return;
    if (c === "HELP" || c === "?") { if (help) { help.hidden = !help.hidden; } return; }
    if (c === "LIGHT" || c === "DARK" || c === "DESK") { setDesk(c === "DESK" ? root.getAttribute("data-desk") !== "light" : c === "LIGHT", true); say(root.getAttribute("data-desk") === "light" ? "LIGHT DESK" : "DARK DESK", true); return; }
    if (c === "ALL" || c === "READ ALL") { setTabbed(false); say("READ ALL", true); return; }
    if (c === "TABS") { setTabbed(true); say("TABS", true); return; }
    if (c === "NEXT" || c === "N" || c === "]") { step(1); return; }
    if (c === "PREV" || c === "P" || c === "[") { step(-1); return; }
    if (c === "TOP") { toTop(); return; }
    if (c === "RESET READ") { store(RKEY, "[]"); read = {}; paintTabs(); paintCtx(); paintDir(); say("READ STATUS CLEARED", true); return; }
    if (c === T.code) { if (secs[0]) go(secs[0].id); say(c + " · THIS PAGE", true); return; }
    if (routes[c]) { say("LOADING " + c, true); window.location.href = routes[c]; return; }
    var hit = null, num = c.replace(/^S/, "");
    if (/^\d+$/.test(num)) secs.forEach(function (s) { if (+s._num === +num) hit = s.id; });
    if (!hit && ALIAS[c] && byId[ALIAS[c]]) hit = ALIAS[c];
    if (!hit) secs.forEach(function (s) { if (!hit && (s.id.toUpperCase() === c || s._short.indexOf(c) === 0)) hit = s.id; });
    if (!hit && c.length > 2) secs.forEach(function (s) { if (!hit && (s._short.indexOf(c) >= 0 || s._title.toUpperCase().indexOf(c) >= 0)) hit = s.id; });
    if (hit) { go(hit); say("→ " + byId[hit]._short, true); return; }
    say("UNKNOWN FUNCTION: " + c + " · TYPE HELP");
  }
  if (form && inp) {
    form.addEventListener("submit", function (e) { e.preventDefault(); run(inp.value); inp.value = ""; });
    inp.addEventListener("keydown", function (e) { if (e.key === "Escape") { inp.value = ""; inp.blur(); if (help) help.hidden = true; } });
  }
  if (help) help.addEventListener("click", function (e) { var b = e.target.closest("[data-run]"); if (b) { run(b.getAttribute("data-run")); help.hidden = true; } });
  document.addEventListener("keydown", function (e) {
    var t = e.target, tag = t && t.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "/" && inp) { e.preventDefault(); inp.focus(); }
    else if (e.key === "]") step(1);
    else if (e.key === "[") step(-1);
  });

  /* ---------- start ---------- */
  measure();
  var rz;
  window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(measure, 120); });
  paintDir();
  route(location.hash);
  if (!cur && secs[0]) show(secs[0].id);
  window.UTerm = { show: show, select: select, clear: clearSel, run: run };
})();
