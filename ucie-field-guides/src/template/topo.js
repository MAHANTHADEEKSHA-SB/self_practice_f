/* Interactive block diagram ("block map"): boxes and typed arrows drawn from data,
   with zoom, fit, labels, pan and click-to-inspect. Data format: docs/ARCHITECTURE.md. */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var KIND_NAME = { block: "block", focus: "focus block", iface: "interface / packet", remote: "far side", group: "group" };
  var TYPE_NAME = { cmd: "Command / control", data: "Data / access", ret: "Return path / status", mgmt: "Management / sideband" };
  var SAMPLE = {
    cmd: 'stroke="var(--lp)" stroke-width="2.4"',
    data: 'stroke="var(--pl)" stroke-width="2.4"',
    ret: 'stroke="var(--pl)" stroke-width="2.6" stroke-dasharray="2 5" stroke-linecap="round"',
    mgmt: 'stroke="var(--sb)" stroke-width="2" stroke-dasharray="8 5"'
  };
  var CH = 7.9; /* approximate width of one 13 px monospace character */

  function mk(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sample(t) { return '<svg width="36" height="8" aria-hidden="true"><line x1="1" y1="4" x2="35" y2="4" ' + SAMPLE[t] + "/></svg>"; }
  function lines(s) { return s ? String(s).split("\n") : []; }

  function edgePoints(e, N) {
    if (e.pts) return e.pts;
    var a = N[e.from], b = N[e.to];
    if (!a || !b) throw new Error("topo: unknown node in edge " + e.id);
    var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ox <= 0 && oy > 0) {            /* side by side: horizontal arrow */
      var y = e.y != null ? e.y : Math.max(a.y, b.y) + oy / 2;
      var x1 = a.x + a.w <= b.x ? a.x + a.w : a.x, x2 = a.x + a.w <= b.x ? b.x : b.x + b.w;
      return [[x1, y], [x2, y]];
    }
    if (oy <= 0 && ox > 0) {            /* stacked: vertical arrow */
      var x = e.x != null ? e.x : Math.max(a.x, b.x) + ox / 2;
      var y1 = a.y + a.h <= b.y ? a.y + a.h : a.y, y2 = a.y + a.h <= b.y ? b.y : b.y + b.h;
      return [[x, y1], [x, y2]];
    }
    /* diagonal: elbow from the side of a to the top/bottom of b */
    var ax = a.x + a.w <= b.x ? a.x + a.w : a.x, ay = a.y + a.h / 2;
    var bx = b.x + b.w / 2, by = a.y < b.y ? b.y : b.y + b.h;
    return [[ax, ay], [bx, ay], [bx, by]];
  }

  function render(host, D, api) {
    api = api || {};
    var W = D.w || 1000, H = D.h || 540, uid = host.id || "tmap";
    var N = {}, ADJ = {};
    (D.nodes || []).forEach(function (n) { N[n.id] = n; ADJ[n.id] = []; });
    (D.edges || []).forEach(function (e) { if (ADJ[e.from]) ADJ[e.from].push(e); if (ADJ[e.to] && e.to !== e.from) ADJ[e.to].push(e); });
    var used = {};
    (D.edges || []).forEach(function (e) { used[e.type] = 1; });
    var legend = D.legend || {};

    host.classList.add("topo");
    host.innerHTML =
      '<div class="tp-head"><div class="tp-title"><b>' + esc(D.title || "Block map") + "</b></div>" +
      (D.sub ? '<div class="tp-sub">' + esc(D.sub) + "</div>" : "") + "</div>" +
      '<div class="tp-bar" role="toolbar" aria-label="Diagram controls">' +
      '<button type="button" data-z="out" aria-label="Zoom out">−</button>' +
      '<button type="button" data-z="in" aria-label="Zoom in">+</button>' +
      '<button type="button" data-z="fit">FIT</button>' +
      '<button type="button" data-z="one">1x</button>' +
      '<button type="button" data-z="lab" aria-pressed="true">LABELS</button>' +
      '<button type="button" data-z="hide" aria-pressed="false">HIDE</button>' +
      '<span class="zl" aria-live="polite"></span></div>' +
      '<div class="tp-leg">' + ["cmd", "data", "ret", "mgmt"].filter(function (t) { return used[t]; }).map(function (t) {
        return "<span>" + sample(t) + esc(legend[t] || TYPE_NAME[t]) + "</span>";
      }).join("") + "</div>" +
      '<div class="tp-hint">Click a box or arrow to inspect · drag or scroll inside the diagram to pan</div>' +
      '<div class="tp-canvas"></div>';
    var canvas = host.querySelector(".tp-canvas"), zl = host.querySelector(".zl");

    var svg = mk("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": D.aria || D.title || "Block map" }, canvas);
    var defs = mk("defs", {}, svg);
    ["cmd", "data", "ret", "mgmt"].forEach(function (t) {
      var m = mk("marker", { id: uid + "-mk-" + t, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" }, defs);
      mk("path", { d: "M0,0 L10,5 L0,10 z", "class": "mk-" + t }, m);
    });
    var gGroups = mk("g", {}, svg), gNodes = mk("g", {}, svg), gEdges = mk("g", {}, svg);
    var els = {};

    (D.nodes || []).forEach(function (n) {
      var k = n.k || "block", grp = k === "group";
      var g = mk("g", { "class": "tn k-" + k + (n.info ? " info" : ""), "data-id": n.id }, grp ? gGroups : gNodes);
      if (!grp || n.info) { g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", (n.label || "").replace(/\n/g, " ") + (n.sub ? ": " + n.sub.replace(/\n/g, " ") : "")); }
      mk("rect", { "class": "bx", x: n.x, y: n.y, width: n.w, height: n.h }, g);
      if (grp) {
        mk("text", { "class": "lb", x: n.x + 12, y: n.y + 20 }, g).textContent = n.label || "";
      } else {
        var L = lines(n.label), S = lines(n.sub), total = L.length * 21 + S.length * 17;
        var y0 = n.y + n.h / 2 - total / 2 + 15;
        L.forEach(function (t, i) { mk("text", { "class": "lb", x: n.x + n.w / 2, y: y0 + i * 21 }, g).textContent = t; });
        S.forEach(function (t, i) { mk("text", { "class": "sb", x: n.x + n.w / 2, y: y0 + L.length * 21 + 2 + i * 17 }, g).textContent = t; });
      }
      if (n.tag) {
        var tg = mk("g", { "class": "tg" }, g), tw = n.tag.length * 7 + 12;
        mk("rect", { x: n.x + 8, y: n.y - 10, width: tw, height: 19 }, tg);
        mk("text", { x: n.x + 14, y: n.y + 4 }, tg).textContent = n.tag;
      }
      els["n:" + n.id] = g;
    });

    (D.edges || []).forEach(function (e, i) {
      e.id = e.id || "e" + i;
      var P = edgePoints(e, N);
      var d = P.map(function (p, j) { return (j ? "L" : "M") + p[0] + "," + p[1]; }).join(" ");
      var g = mk("g", { "class": "te t-" + e.type, "data-id": e.id, tabindex: "0", role: "button", "aria-label": TYPE_NAME[e.type] + ": " + String(e.label || "").replace(/\n/g, " ") }, gEdges);
      mk("path", { "class": "hit", d: d }, g);
      var ln = mk("path", { "class": "ln", d: d }, g);
      ln.setAttribute("marker-end", "url(#" + uid + "-mk-" + e.type + ")");
      if (e.both) ln.setAttribute("marker-start", "url(#" + uid + "-mk-" + e.type + ")");
      if (e.label) {
        var best = 0, bl = -1;
        for (var j = 1; j < P.length; j++) { var l = Math.abs(P[j][0] - P[j - 1][0]) + Math.abs(P[j][1] - P[j - 1][1]); if (l > bl) { bl = l; best = j; } }
        var t = e.lt != null ? e.lt : 0.5;
        var mx = P[best - 1][0] + (P[best][0] - P[best - 1][0]) * t + (e.ldx || 0);
        var my = P[best - 1][1] + (P[best][1] - P[best - 1][1]) * t + (e.ldy || 0);
        var LL = lines(e.label), lw = Math.max.apply(null, LL.map(function (s) { return s.length; })) * CH + 16, lh = LL.length * 16 + 8;
        var lab = mk("g", { "class": "te-lab" }, g);
        mk("rect", { x: mx - lw / 2, y: my - lh / 2, width: lw, height: lh }, lab);
        LL.forEach(function (s, k) { mk("text", { x: mx, y: my - lh / 2 + 16.5 + k * 16 }, lab).textContent = s; });
      }
      els["e:" + e.id] = g;
    });

    /* ---- selection ---- */
    var current = null;
    function clear(silent) {
      Object.keys(els).forEach(function (k) { els[k].classList.remove("sel", "near"); });
      host.classList.remove("picking");
      current = null;
      if (!silent && api.clear) api.clear();
    }
    function pick(key) {
      var el = els[key];
      if (!el) return;
      clear(true);
      current = key;
      el.classList.add("sel");
      host.classList.add("picking");
      var kind = key.charAt(0), id = key.slice(2), item, rel = [];
      if (kind === "n") {
        item = N[id];
        ADJ[id].forEach(function (e) {
          els["e:" + e.id].classList.add("near");
          var other = e.from === id ? e.to : e.from;
          if (els["n:" + other]) els["n:" + other].classList.add("near");
          rel.push({ label: (e.from === id ? "→ " : "← ") + String(e.label || TYPE_NAME[e.type]).replace(/\n/g, " "), key: "e:" + e.id });
        });
      } else {
        item = (D.edges || []).filter(function (e) { return e.id === id; })[0];
        [item.from, item.to].forEach(function (nid, j) {
          if (els["n:" + nid]) {
            els["n:" + nid].classList.add("near");
            rel.push({ label: (j ? "TO " : "FROM ") + String(N[nid].label || nid).replace(/\n/g, " "), key: "n:" + nid });
          }
        });
      }
      var info = item.info || {};
      function nm(x) { return String((x && x.label) || "").replace(/\n/g, " "); }
      function within(n) {
        return (D.nodes || []).filter(function (g) {
          return g.k === "group" && g !== n && n.x >= g.x && n.y >= g.y && n.x + n.w <= g.x + g.w && n.y + n.h <= g.y + g.h;
        }).sort(function (a, b) { return b.w * b.h - a.w * a.h; }).map(nm);
      }
      function where(n) { var g = within(n); return (g.length ? g[g.length - 1] + " / " : "") + nm(n); }
      var path, code;
      if (kind === "n") {
        path = within(item).concat([nm(item)]);
        code = [["kind", KIND_NAME[item.k || "block"]], ["links", ADJ[id].length + (ADJ[id].length === 1 ? " arrow" : " arrows")]];
      } else {
        path = [info.t || nm(item)];
        code = [["type", TYPE_NAME[item.type].toLowerCase()]].concat(item.both ? [["ends", where(N[item.from]) + " ↔ " + where(N[item.to])]] : [["from", where(N[item.from])], ["to", where(N[item.to])]]);
      }
      if (api.select) api.select({
        path: path, code: code,
        type: kind === "n" ? "node" : item.type,
        typeName: kind === "n" ? (item.k === "group" ? "Group" : "Block") : TYPE_NAME[item.type],
        title: info.t || String(item.label || "").replace(/\n/g, " "),
        sub: kind === "n" ? String(item.sub || "").replace(/\n/g, " · ") : "",
        what: info.what, why: info.why, facts: info.facts, ref: info.ref, tag: info.tag,
        go: info.go, href: item.href || info.href,
        rel: rel.map(function (r) { return { label: r.label, run: function () { pick(r.key); focusEl(r.key); } }; })
      });
    }
    function focusEl(key) { var el = els[key]; if (el && el.focus) { try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); } } }
    svg.addEventListener("click", function (ev) {
      var t = ev.target.closest ? ev.target.closest(".tn, .te") : null;
      if (moved) return;
      if (!t) { clear(); return; }
      var key = (t.classList.contains("tn") ? "n:" : "e:") + t.getAttribute("data-id");
      if (t.classList.contains("k-group") && !t.classList.contains("info")) { clear(); return; }
      pick(key);
    });
    svg.addEventListener("dblclick", function (ev) {
      var t = ev.target.closest ? ev.target.closest(".tn") : null;
      var n = t && N[t.getAttribute("data-id")];
      if (n && n.href) window.location.href = n.href;
    });
    svg.addEventListener("keydown", function (ev) {
      var t = ev.target;
      if ((ev.key === "Enter" || ev.key === " ") && t.getAttribute && t.getAttribute("data-id")) {
        ev.preventDefault();
        pick((t.classList.contains("tn") ? "n:" : "e:") + t.getAttribute("data-id"));
      } else if (ev.key === "Escape") { clear(); }
    });

    /* ---- zoom, fit, labels, hide, pan ---- */
    var z = 1, fitMode = true;
    function apply() {
      svg.setAttribute("width", Math.round(W * z));
      svg.setAttribute("height", Math.round(H * z));
      zl.textContent = Math.round(z * 100) + "%";
    }
    function fitZ() { var cw = canvas.clientWidth; return cw ? Math.max(0.3, Math.min(1.5, (cw - 2) / W)) : 0; }
    function fit(force) {
      var f = fitZ();
      if (!f) return;
      z = force || f >= 0.62 ? f : 0.62; /* on phones keep text readable and scroll instead */
      fitMode = true;
      apply();
    }
    host.querySelector(".tp-bar").addEventListener("click", function (ev) {
      var b = ev.target.closest("button");
      if (!b) return;
      var a = b.getAttribute("data-z");
      if (a === "in") { z = Math.min(3, z * 1.25); fitMode = false; apply(); }
      else if (a === "out") { z = Math.max(0.25, z / 1.25); fitMode = false; apply(); }
      else if (a === "fit") { canvas.hidden = false; fit(true); }
      else if (a === "one") { z = 1; fitMode = false; apply(); }
      else if (a === "lab") { var on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on ? "true" : "false"); host.classList.toggle("nolab", !on); }
      else if (a === "hide") { var hid = !canvas.hidden; canvas.hidden = hid; b.setAttribute("aria-pressed", hid ? "true" : "false"); b.textContent = hid ? "SHOW" : "HIDE"; if (!hid) fit(true); }
    });
    var drag = null, moved = false;
    canvas.addEventListener("pointerdown", function (ev) {
      moved = false;
      if (ev.pointerType !== "mouse" || ev.button !== 0) return;
      drag = { x: ev.clientX, y: ev.clientY, l: canvas.scrollLeft, t: canvas.scrollTop };
    });
    window.addEventListener("pointermove", function (ev) {
      if (!drag) return;
      var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      moved = true;
      canvas.classList.add("drag");
      canvas.scrollLeft = drag.l - dx; canvas.scrollTop = drag.t - dy;
    });
    window.addEventListener("pointerup", function () { drag = null; canvas.classList.remove("drag"); setTimeout(function () { moved = false; }, 0); });

    apply();
    fit(false);
    var rt;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { if (fitMode) fit(false); }, 150); });
    return { refit: function () { if (fitMode || !svg.getAttribute("width")) fit(false); }, pick: function (id) { pick("n:" + id); }, clear: clear };
  }

  window.UTopo = { render: render, TYPE_NAME: TYPE_NAME };
})();
