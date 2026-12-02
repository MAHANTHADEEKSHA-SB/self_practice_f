# Architecture: how a guide page is built

Technical reference for editing or adding guides. For the rules and commands see [AGENTS.md](../AGENTS.md); for history, status and validation see [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md).

## 1. Build pipeline

`tools/build.py` turns sources into self-contained pages. Each output file contains all of its CSS and JavaScript; nothing is loaded at runtime except the optional Google Fonts stylesheet.

```text
src/template/head.html   ({{title}} replaced)
+ <style> style.css + extra.css + src/guides/<slug>/style.css (optional) + terminal.css </style>
+ desk script (applies the saved LIGHT/DARK choice before first paint)
+ <body class="term">  command bar + context strip          (generated from series.json)
+ src/guides/<slug>/body1.html, body2.html, ... (joined in file-name order;
                         "0 · Block map" section inserted after <main> if topo.js exists)
+ function directory (nav#tdir) + context panel (aside.tctx) + window.TERM data
+ <script> src/guides/<slug>/data.js </script>          sets window.PAGE, may define widgets
+ <script> engine_pre.js + wave_engine.js + engine_post.js </script>
+ <script> src/guides/<slug>/topo.js + template/topo.js </script>   (only if topo.js exists)
+ <script> template/terminal.js </script>
= guides/<slug>.html
```

- **Guide list:** `src/series.json` holds the hub entry and one entry per guide, in stack order (the order of the function directory). Fields: `slug`, `code` (the command-bar code), `label` (directory text), `title` (page title), `ch` (chapters), `fn` (one-line function), `aliases` (extra command words), `what` and `why` (default context-panel text), `ctx` (context-strip rows as `[key, value]` or `[key, value, cssClass]`) and `online` (the claude.ai URL of the online edition). A guide is built only if `src/guides/<slug>/` exists; the hub only if `src/hub/body.html` exists.
- **Standalone pages:** a guide folder may hold `standalone.html` (a complete document) instead of `body*.html` + `data.js`. FDI works this way. It must contain exactly one `</head>`, `<body>`, `<main>` and `</body>`; the build injects `terminal.css` before `</head>`, the command bar after `<body>`, the block map after `<main>`, and the directory, panel and scripts before `</body>`.
- **Hub:** `index.html` = head + base CSS + `src/hub/body.html` + `src/hub/hub.js`, with the same desk and the stack map from `src/hub/topo.js`. There is no waveform engine on the hub. `hub.js` renders the guide cards (`#glist`) and the topic finder (`#tbody-topics`) from two arrays at the top of the file.
- **`--check`:** builds in memory and compares with the files on disk, ignoring line-ending differences. **`--publish DIR`:** writes copies whose links (directory, hub link, links inside the content) point at the `online` URLs, for republishing the claude.ai editions; never commit them. **`tools/check_site.py`:** parses every page with `html.parser` and reports broken relative links, missing `#anchors`, duplicate ids, external hosts other than Google Fonts, function directories missing a guide, and hub links missing a guide.

## 2. Page skeleton

A guide body is a sequence of sections. Section ids double as anchors and as tab ids, so they must be unique across the page, including against the ids the desk uses (`blockmap`, `tmap`, `fn`, `fn-in`, `csel`, `tdir` and the other ids in `build.py`); `check_site.py` reports duplicates.

```html
<header class="top"><div class="wrap hero">
  <div class="eyebrow">UCIe 3.0 · Chapter N · Topic</div>
  <h1>UCIe … Field Guide</h1>
  <p class="lede">What this guide covers and why.</p>
  <div class="legend" aria-label="Color legend"><span><i class="sw" style="background:var(--lp)"></i>…</span>…</div>
  <p class="src" style="max-width:76ch"><span class="sl">References</span>… tag key …</p>
</div></header>
<nav class="toc" aria-label="Sections"><div class="wrap"><a href="#why">1 · Why</a> …</div></nav>
<main>
  <section id="why"><div class="wrap"><h2>1 · …</h2> … </div></section>
  …
</main>
<footer><div class="wrap">Built from the UCIe Specification Revision 3.0, Version 1.0 (August 5, 2025), Chapter …</div></footer>
```

At load, `terminal.js` turns this into the desk:

- Every `main > section[id]` becomes a tab. The tab number comes from the `N · ` prefix of its `h2`; the short tab label comes from the matching link in `nav.toc`, which is then rebuilt as the tab strip. Keep the toc links and the `h2` numbers in step.
- Each section becomes a panel: `terminal.js` moves the `h2` and the `p.sub` right after it into a header band (`.shead`) with a label (`NN / CODE / TAB`), and the rest of the section into `.sbody`. The header's **TOP SPEC** box is computed from the `§` citations in the section: the deepest section prefix shared by at least 60% of them, otherwise the two most-cited sections. On the block-map tab it uses the map's `ref` fields.
- The hero (`header.top`) shows only on the `why` tab (or the first content tab if there is none); elsewhere the panel label and the context strip name the guide.
- Each section gets previous / next links at its foot.
- Rule cards (`.wcard`) and signal-table rows (`#sigbody tr`) become inspectable: a click shows them in the context panel.
- Without JavaScript nothing is hidden: the page reads as one long document.

Building blocks (all defined in `src/template/style.css` and `extra.css`):

| Class | Use |
| --- | --- |
| `.grid.g2` / `.grid.g3` | Responsive card grids (300 px / 250 px minimum columns) |
| `.twocol` | Two responsive columns (320 px minimum) |
| `.card` with `.tagline`, `h3`, `p` | Content card |
| `.tbl-wrap > table` | Scrollable table; add `.diff` for side-by-side comparisons, `.refidx` for the spec index |
| `.flow > div > .n + p` | Numbered step list |
| `.stage > div > b` | Small labelled boxes (layouts, states); `.on` highlights one |
| `.bitfield` | Bit or byte field diagram |
| `.callout` | Highlighted note |
| `.chips > button.chip[aria-pressed]` | Filter chips |
| `p.src > span.sl` | Citation line ("Spec", "References") |
| `span.kind.spec`, `.derived`, `.illus`, `.bg` | Tags |
| `span.ref` | Inline monospace spec reference |
| `figure > svg` | Inline SVG diagram; give it `role="img"` and a descriptive `aria-label`; colors via CSS variables |

Colors are CSS variables: `--lp` amber (upper layer, requester, transmitter or software), `--pl` cyan (lower layer, responder, hardware or clock), `--sb` violet (sideband), `--bad` red (errors and warnings), `--hl` highlight, plus `--bg`, `--surface`, `--ink`, `--muted`, `--line`. `terminal.css` redefines them on `body.term` for the dark desk, and again under `html[data-desk="light"]` for the light desk, so always use the variables and never hard-coded colors.

## 3. Snippets

### Rule card (`#rationale`)

```html
<section id="rationale"><div class="wrap">
  <h2>N · Why each rule exists</h2>
  <div class="chips" role="group" aria-label="Filter rules by area" id="whychips"></div>
  <div class="whys">
    <article class="wcard" data-g="GROUPKEY">
      <div class="meta"><span>Area</span><span>§x.y p.N</span></div>
      <h3>Short rule name</h3>
      <p class="rule">The rule in one or two sentences.</p>
      <div class="part"><span class="l l-why">Why</span><p>The reason.</p></div>
      <div class="part ex"><span class="l l-ex">Real-time example</span><p>A concrete case.</p></div>
      <div class="part brk"><span class="l l-brk">If you break it</span><p>What goes wrong.</p></div>
      <div class="part checks"><span class="l l-src">Check it in the spec</span><ul>
        <li><span class="kind spec">Spec</span>What <span class="ref">§x.y, p.N</span></li>
        <li><span class="kind derived">Derived</span>what was worked out</li>
      </ul></div>
    </article>
  </div>
</div></section>
```

`data-g` must match a key in `PAGE.wgroups`. The chips are generated with counts.

### Live scenario viewer (`#live`): copy as is

```html
<section id="live"><div class="wrap">
  <h2>N · Live scenarios</h2>
  <div class="viewer">
    <div class="tabs" role="tablist" id="tabs" aria-label="Scenarios"></div>
    <div class="vhead"><h3 id="sc-title"></h3><p id="sc-desc"></p><p class="src" id="sc-src"></p></div>
    <div class="scroller" id="wave"></div>
    <div class="steps"><div class="stepbar"><button class="btn" id="prev" type="button">← Previous</button><button class="btn primary" id="next" type="button">Next →</button><div class="dots" id="dots" aria-label="Steps"></div><span class="cycles" id="cyc"></span></div>
    <div class="stepbody"><h3 id="st-title"></h3><p id="st-text"></p><p class="why" id="st-why"></p><p class="src" id="st-src"></p></div></div>
  </div>
</div></section>
```

### Quiz (`#quiz`)

```html
<section id="quiz"><div class="wrap">
  <h2>N · Test yourself</h2>
  <p class="sub">Interview-style questions. <button class="btn" id="qa-toggle" type="button" aria-pressed="false" style="margin-left:8px">Show all answers</button></p>
  <details><summary>Question? <span class="lvl">Basic</span></summary><div><p>Answer.</p><p class="src"><span class="sl">Spec</span>§x.y, p.N</p></div></details>
</div></section>
```

Levels used: Basic, Intermediate, Advanced.

### Optional signal table

```html
<div class="chips" role="group" aria-label="Filter signals by group" id="sigchips"></div>
<div class="tbl-wrap"><table>
  <thead><tr><th>Signal</th><th>Driver</th><th>Kind</th><th>Meaning</th><th>Live behavior</th><th>Spec</th></tr></thead>
  <tbody id="sigbody"></tbody>
</table></div>
```

### Optional mini handshakes

`<div class="mini" id="minis"></div>`, filled from `PAGE.minis`.

## 4. The `window.PAGE` data contract (`data.js`)

`data.js` runs before the engine. Wrap it in an IIFE, define any page-specific widgets first (they run at load and look up their own element ids), then set `window.PAGE`.

```js
(function () {
  function bits(n, ranges) {           // helper: "0" x n with 1s over [from, to] ranges
    var a = []; for (var i = 0; i < n; i++) a.push("0");
    (ranges || []).forEach(function (r) { for (var k = r[0]; k <= r[1]; k++) a[k] = "1"; });
    return a.join("");
  }
  window.PAGE = {
    CW: 34,                  // default waveform column width in px (default 34)
    LW: 196,                 // label column width in px (default 196)
    wgroups: [["all", "All"], ["key", "Label"]],          // rule-card filter chips
    groups:  [["all", "All"], ["key", "Label"]],          // signal-table chips (optional)
    sigs: [[group, name, dirKey, kind, meaning, behavior, ref]],  // signal rows (optional)
    dirName: { lp: "Adapter", pl: "PHY" },                // dirKey -> text
    dirCls:  { lp: "lp", pl: "pl" },                      // dirKey -> color class
    minis: [{ title, tag, text, ref, w: SCENARIO }],      // optional small waveforms
    scenarios: [SCENARIO]                                  // the live viewer
  };
})();
```

A **scenario**:

| Field | Meaning |
| --- | --- |
| `id`, `tab`, `title`, `desc`, `ref` | Identity, tab label, heading, one-line setup, spec reference |
| `unit` | Column unit shown in the step bar: `"cycles"`, `"UI"`, `"steps"`, `"ms"` and so on |
| `n` | Number of columns |
| `cw` | Optional column width for this scenario (overrides `PAGE.CW`) |
| `gaps` | Optional column indexes drawn as compressed time (zig-zag, contents hidden) |
| `aria` | Optional accessible name for the SVG |
| `sig` | Rows (below) |
| `steps` | `[{ r: [first, last], t: title, x: text, w: optional "why" note, s: spec ref }]`; `r` highlights those columns |

A **row**: `{ name, d, t, v }`

- `d` sets the color: `"lp"`, `"pl"`, `"sb"` or `"note"`.
- `t: "bit"`: `v` is a string of `0` and `1`, one character per column.
- `t: "bus"`: `v` is an array of labels. Consecutive equal labels merge into one hexagon. `""` draws an idle line.
- `t: "note"`: `v` is an array of labels drawn as rounded boxes. `""` draws nothing. Consecutive equal labels merge.

Every row must have exactly `n` entries (the engine warns in the console otherwise). Labels wider than their bar are cut with an ellipsis (the full text stays in a tooltip), so increase `cw` or shorten labels.

## 5. Block maps (`topo.js`)

`src/guides/<slug>/topo.js` (and `src/hub/topo.js`) sets `window.TOPO`; `src/template/topo.js` draws it as an SVG into `#tmap` and wires it to the context panel. Coordinates are in SVG units. On load and resize the map scales to fit its column but not below 62 %, so text stays readable on a phone (the map then pans); the FIT button forces a full fit.

```js
window.TOPO = {
  title: "Logical PHY / from RDI bytes to lanes",   // shown above the map
  sub: "One line on what the map shows.",
  w: 1100, h: 560,                                    // viewBox size
  legend: { data: "Data bytes and lanes", cmd: "Framing / clock", mgmt: "Sideband" },  // per-map names
  nodes: [NODE],
  edges: [EDGE]
};
```

A **node**: `{ id, k, label, sub, tag, x, y, w, h, href, info }`

| Field | Meaning |
| --- | --- |
| `k` | `block` (default), `focus` (the guide's own block, amber), `iface` (interface or packet, cyan outline), `remote` (dashed, partner die), `group` (dashed container with a corner label; drawn behind nodes; clickable only if it has `info`) |
| `label`, `sub` | Title (21-unit lines) and subtitle (17-unit lines); `\n` breaks lines. Text is not wrapped: size `w` for the longest line (about 8 units per character for labels, 7 for subtitles) |
| `tag` | Optional small badge on the top edge, for example `REMOTE DIE` |
| `href` | Optional page opened on double-click and offered as "Open guide" in the panel (used on the hub) |

An **edge**: `{ from, to, type, label, both, x, y, pts, lt, ldx, ldy, info }`

| Field | Meaning |
| --- | --- |
| `type` | `cmd` amber solid, `data` cyan solid, `ret` cyan dotted, `mgmt` violet dashed |
| Route | Side-by-side nodes get a horizontal arrow (set its height with `y`); stacked nodes a vertical one (set `x`); otherwise an elbow. `pts: [[x, y], …]` overrides the route completely |
| `both` | Arrowheads at both ends |
| `label` | Drawn on the longest segment at fraction `lt` (default 0.5), shifted by `ldx` / `ldy`. Its box is about 7.9 units per character + 16 wide: leave room in the channel |

`title` is `"Subject / headline"`: the headline becomes the tab's panel headline, the subject the map panel's title, and `sub` the tab's summary.

`info` (nodes and edges) fills the component inspector (and the context panel when the inspector is not beside the map): `{ t, what, why, facts: [..], ref, tag, go }`. `t` is the panel title for an edge (nodes use `label`); `ref` is the citation, tagged `Spec` unless `tag` says `derived`, `illus` or `bg`; `go` is the id of the tab that explains it (shown as an "Open tab" button). Every `info` must cite § and page like the rest of the page, and the facts must come from the guide's own verified text.

After editing a map, rebuild and look at it: labels must not overlap boxes or each other, and the guide should still not scroll sideways at 390 px.

## 6. The desk (`terminal.css`, `terminal.js`)

- **Layout:** a CSS grid on `body.term`: command bar, tab strip, header, content, footer in the middle column; function directory left, context panel right. Below 1320 px the side columns narrow; below 980 px the page is one column, the directory becomes a horizontal strip and the context panel a bottom sheet (opened by selecting something or by **CONTEXT**).
- **State:** `localStorage` keys `ucie-desk` (`light` or `dark`), `ucie-read:<slug>` (read tab ids) and `ucie-total:<slug>` (tab count, used by the hub). All access is wrapped in try/catch, so blocked storage only loses the memory.
- **Routing:** the URL hash is the current tab (`#live`); links to `#ids` inside a section switch to its tab and scroll to it. Back and forward work.
- **Commands:** `run()` in `terminal.js` maps guide codes and aliases (from `window.TERM`, built from `series.json`) to pages, and words such as `MAP`, `LIVE` or `RULES` to tabs. Add a page-specific tab word to `ALIAS` there.
- **Component inspector:** `#tinsp`, next to `#tmap` inside `.tpgrid`. A container query on `main` puts it beside the map when the content column is at least 1080 px wide (about a 1600 px window); otherwise it sits below the map and map selections also go to the context panel. It shows the selection's path (guide code, enclosing groups, label), a `key = value` box (kind and link count for a box; type and ends for an arrow; the tab), the explanation, `Lead: text` facts as rows with an amber lead, the citation and connected items. With nothing selected it lists every component that has `info`.
- **API:** `window.UTerm = { show(id), select(item), clear(), run(text) }`. `select` takes the same fields as `info` plus `title`, `typeName`, `sub`, `html` (preformatted body) and `rel` (related items with a `run` callback).

## 7. Adding a new guide

1. Pick a kebab-case slug, for example `streaming-protocol`.
2. Create `src/guides/streaming-protocol/` with `body1.html` (header, toc, first sections), more `bodyN.html` as needed (the last one closes `</main>` and holds the `<footer>`), `data.js`, and a `topo.js` block map (section 5).
3. Add an entry to `src/series.json` in stack order: slug, a short unique `code` (for example `STRM`), label, title, chapters, function, aliases, `what`, `why`, `ctx` rows, and `online` (leave the hub URL until an online copy exists).
4. Add the guide to the hub: a card in the `G` array and topics in the `T` array of `src/hub/hub.js`, and a box with an `href` in `src/hub/topo.js`.
5. Add a row to the guide table in `README.md`, the coverage table in `PROJECT_CONTEXT.md`, and an entry in `CHANGELOG.md`.
6. Run `python tools/build.py`, `python tools/build.py --check` and `python tools/check_site.py`, then open the page and check it at desktop width and at 390 px.
7. Rebase on the latest `main`, commit as `feat(ucie-field-guides): add Streaming protocol guide` on a `feat/…` branch, update `PROJECT_CONTEXT.md`, and open a pull request.

## 8. Editing an existing guide

- Text, cards, tables and SVGs: `src/guides/<slug>/body*.html`.
- Waveforms and widgets: `src/guides/<slug>/data.js`.
- Block map: `src/guides/<slug>/topo.js` (section 5). Directory text, codes and context-panel defaults: `src/series.json`.
- Shared look or engine behavior: `src/template/`. A change here affects every guide (the desk files also affect FDI and the hub), so rebuild everything and spot-check several pages, including one with a signal table and minis (RDI), one with `cw` overrides (Electrical & UCIe-3D), the standalone FDI page and the hub.
- FDI: `src/guides/fdi/standalone.html` (its own CSS and engine copy; the template was extracted from it, so fixes may need applying in both places). The desk is injected into it like any other page.
