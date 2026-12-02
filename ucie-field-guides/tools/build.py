#!/usr/bin/env python3
"""Build the UCIe 3.0 field guides from ``src/``.

Writes one self-contained HTML file per guide into ``guides/`` and the hub
page to ``index.html``. Only the Python standard library is needed.

Usage (run from anywhere):
    python tools/build.py                 # rebuild every page
    python tools/build.py --check         # exit 1 if the committed pages are stale
    python tools/build.py --publish DIR   # copies whose links point at the online
                                          # (claude.ai) editions, for republishing

Source layout:
    src/series.json     guide order, codes, chapters and panel text (one place)
    src/template/       shared head and CSS, the waveform engine, the terminal
                        desk (terminal.css, terminal.js) and the block-map
                        engine (topo.js)
    src/guides/<slug>/  body*.html (joined in name order), data.js, optional
                        style.css, optional topo.js (block map); a guide may
                        instead provide one standalone.html document
    src/hub/            body.html, hub.js and topo.js for index.html

Every page gets the same desk around its own content: the command bar and
context strip, the function directory, the context / interpretation panel
and, when a topo.js exists, a "0 · Block map" tab. Only guides whose source
folder exists are built and listed, so the site is consistent at every stage.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
SERIES = json.loads((SRC / "series.json").read_text(encoding="utf-8"))
HUB = SERIES["hub"]
DESK_SCRIPT = ('<script>try{if(localStorage.getItem("ucie-desk")==="light")'
               'document.documentElement.setAttribute("data-desk","light")}catch(e){}</script>')
MODE_LINE = "Reference mode / study notes · verify at cited page"
BLOCKMAP = ('<section id="blockmap"><div class="wrap">\n'
            '  <h2>0 · {title}</h2>\n'
            '  <p class="sub">Every box and arrow is clickable. The inspector shows what it is, '
            'why it exists and where the spec defines it.</p>\n'
            '  <div class="tpgrid"><div id="tmap" class="topo"><p style="padding:16px">The block map needs JavaScript. '
            'The other tabs work without it.</p></div>\n'
            '  <aside class="tinsp" id="tinsp" aria-label="Component inspector" hidden></aside></div>\n'
            '</div></section>\n')
HELP_ROWS = [
    ("PROTO · FDI · D2D · RDI …", "open that guide (codes as in the function directory)"),
    ("HUB", "all guides and the whole-stack map"),
    ("MAP", "the block map of this page"),
    ("3 or S3", "tab 3"),
    ("WHY · RULES · LIVE · QUIZ · REFS", "jump to that tab"),
    ("NEXT · PREV", "next or previous tab (keys ] and [ work too)"),
    ("ALL · TABS", "read every tab as one page, or go back to tabs"),
    ("LIGHT · DARK", "desk colours"),
    ("RESET READ", "clear the read marks for this page"),
    ("/", "focus this bar from anywhere; Esc clears it"),
]
KEY = [('stroke="var(--lp)" stroke-width="2.4"', "Command / control / request"),
       ('stroke="var(--pl)" stroke-width="2.4"', "Data / access"),
       ('stroke="var(--pl)" stroke-width="2.6" stroke-dasharray="2 5" stroke-linecap="round"', "Return path / status / completion"),
       ('stroke="var(--sb)" stroke-width="2" stroke-dasharray="8 5"', "Management / sideband / dependency")]


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def e(text) -> str:
    return html.escape(str(text), quote=True)


def present() -> list[dict]:
    """Guides that have sources, in directory order."""
    return [g for g in SERIES["guides"] if (SRC / "guides" / g["slug"]).is_dir()]


def has_hub() -> bool:
    return (SRC / "hub" / "body.html").exists()


class Links:
    """Where links point: relative files (repository) or online URLs (publish)."""

    def __init__(self, on_hub: bool, online: bool):
        self.on_hub, self.online = on_hub, online

    def hub(self) -> str:
        if self.online:
            return HUB["online"]
        return "index.html" if self.on_hub else "../index.html"

    def guide(self, g: dict) -> str:
        if self.online:
            return g["online"]
        return f"guides/{g['slug']}.html" if self.on_hub else f"{g['slug']}.html"


def tbar(meta: dict, links: Links) -> str:
    rows = [["Context", f"UCIe 3.0 / {meta['code']}"]] + meta.get("ctx", [])
    ctx = "".join((f'<span class="{e(r[2])}">' if len(r) > 2 else "<span>") + f"<i>{e(r[0])}</i>{e(r[1])}</span>" for r in rows)
    opts = "".join(f'<option value="{e(g["code"])}">{e(g["label"])}</option>' for g in present())
    opts += '<option value="HUB">All guides</option><option value="MAP">Block map</option><option value="HELP">Commands</option>'
    helpdl = "".join(f"<dt>{e(a)}</dt><dd>{e(b)}</dd>" for a, b in HELP_ROWS)
    return f'''<header class="tbar">
  <div class="tb1">
    <a class="brand" href="{e(links.hub())}" title="All guides"><b>UCIe</b><span>// SPEC TERMINAL</span></a>
    <form class="fn" id="fn" role="search" autocomplete="off">
      <label for="fn-in">FUNCTION &gt;</label>
      <input id="fn-in" name="fn" list="fn-list" placeholder="FDI · LTSM · MAP · 3 · HELP" spellcheck="false" autocapitalize="characters">
      <button type="submit">GO</button>
    </form>
    <button type="button" class="tbtn" id="desk" aria-pressed="false">LIGHT DESK</button>
    <button type="button" class="tbtn" id="readall" aria-pressed="false">READ ALL</button>
    <button type="button" class="tbtn ctxbtn" id="ctx-open">CONTEXT</button>
  </div>
  <div class="tb2">{ctx}<span class="ok">{e(MODE_LINE)}</span></div>
  <div class="fn-msg" id="fn-msg" role="status" aria-live="polite"></div>
  <div class="help" id="help" hidden><h4>FUNCTIONS · TYPE IN THE BAR, THEN GO</h4><dl>{helpdl}</dl></div>
  <datalist id="fn-list">{opts}</datalist>
</header>
'''


def tdir(current: str, links: Links) -> str:
    items = [("hub", "00", HUB["code"], "All guides · stack map", links.hub())]
    items += [(g["slug"], f"{i:02d}", g["code"], g["label"], links.guide(g)) for i, g in enumerate(present(), 1)]
    rows = "".join(
        f'<a class="di" data-slug="{e(slug)}" href="{e(href)}" title="{e(code)} · {e(label)}"' + (' aria-current="page"' if slug == current else "")
        + f'><span class="dn">{n}</span><span class="dc">{e(code)}</span><span class="dp"></span><span class="dl">{e(label)}</span></a>'
        for slug, n, code, label, href in items)
    return (f'<nav class="tdir" id="tdir" aria-label="Function directory"><div class="tdir-in">'
            f'<div class="ph">Function directory</div>{rows}</div></nav>\n')


def tctx(meta: dict) -> str:
    ckey = "".join(f'<span><svg width="34" height="8" aria-hidden="true"><line x1="1" y1="4" x2="33" y2="4" {s}/></svg>{e(t)}</span>'
                   for s, t in KEY)
    return f'''<aside class="tctx" aria-label="Context and interpretation"><div class="tctx-in">
  <div class="ph">Context / interpretation <button type="button" id="ctx-close" aria-label="Close the context panel">×</button></div>
  <div class="blk csel" id="csel" hidden></div>
  <div class="blk"><div class="code">{e(meta["code"])}</div><p>{e(meta["what"])}</p>
    <dl class="kv"><dt>Content</dt><dd>Reference</dd><dt>Function</dt><dd>{e(meta["fn"])}</dd><dt>Chapters</dt><dd>{e(meta["ch"])}</dd>
    <dt>Tab</dt><dd id="kv-tab">—</dd><dt>Read status</dt><dd id="kv-status" class="no">Not read</dd><dt>Progress</dt><dd id="kv-prog">—</dd></dl></div>
  <div class="blk"><h4>Why this block exists</h4><p>{e(meta["why"])}</p></div>
  <div class="blk"><h4>Colour key</h4><div class="ckey">{ckey}</div>
    <p style="margin-top:10px;font-size:12.5px;color:var(--muted)">In waveforms: amber rows are driven by the upper side (lp_*), cyan rows by the lower side (pl_*), violet rows are sideband.</p></div>
  <div class="blk"><h4>Source tags</h4><div class="stags"><span><span class="kind spec">Spec</span></span><span>stated in the spec</span><span><span class="kind derived">Derived</span></span><span>worked out from spec values</span><span><span class="kind illus">Illustrative</span></span><span>example values</span><span><span class="kind bg">Background</span></span><span>outside UCIe</span></div></div>
</div></aside>
'''


def term_data(meta: dict, slug: str, links: Links) -> str:
    data = {
        "slug": slug, "code": meta["code"], "hub": links.hub(),
        "guides": [{"code": g["code"], "href": links.guide(g), "aliases": g.get("aliases", [])} for g in present()],
    }
    return "<script>window.TERM = " + json.dumps(data, ensure_ascii=False) + ";</script>\n"


def scripts(folder: Path) -> str:
    out = ""
    if (folder / "topo.js").exists():
        out += ("<script>\n" + read(folder / "topo.js") + "\n</script>\n"
                "<script>\n" + read(SRC / "template/topo.js") + "\n</script>\n")
    return out + "<script>\n" + read(SRC / "template/terminal.js") + "\n</script>\n"


def with_blockmap(body: str, folder: Path) -> str:
    if not (folder / "topo.js").exists():
        return body
    if body.count("<main>") != 1:
        raise SystemExit(f"error: {folder} must contain exactly one <main>")
    title = "Stack map" if folder.name == "hub" else "Block map"
    return body.replace("<main>", "<main>\n" + BLOCKMAP.replace("{title}", title), 1)


def head(title: str) -> str:
    return read(SRC / "template/head.html").replace("{{title}}", e(title))


def base_css() -> str:
    return read(SRC / "template/style.css") + read(SRC / "template/extra.css")


def shell(meta: dict, slug: str, css: str, inner: str, tail: str, folder: Path, links: Links) -> str:
    return (head(meta["title"]) + "\n<style>\n" + css + read(SRC / "template/terminal.css") + "\n</style>\n" + DESK_SCRIPT
            + "\n</head>\n" + f'<body class="term" data-slug="{e(slug)}">\n' + tbar(meta, links)
            + with_blockmap(inner, folder) + tdir(slug, links) + tctx(meta)
            + term_data(meta, slug, links) + tail + scripts(folder) + "</body>\n</html>\n")


def build_guide(g: dict, links: Links) -> str:
    folder = SRC / "guides" / g["slug"]
    standalone = folder / "standalone.html"
    if standalone.exists():
        page = read(standalone)
        for marker in ("</head>", "<body>", "</body>"):
            if page.count(marker) != 1:
                raise SystemExit(f"error: {standalone} must contain exactly one {marker}")
        page = page.replace("</head>", "<style>\n" + read(SRC / "template/terminal.css") + "\n</style>\n" + DESK_SCRIPT + "\n</head>")
        page = page.replace("<body>", f'<body class="term" data-slug="{e(g["slug"])}">\n' + tbar(g, links))
        page = with_blockmap(page, folder)
        return page.replace("</body>", tdir(g["slug"], links) + tctx(g) + term_data(g, g["slug"], links)
                            + scripts(folder) + "</body>")
    bodies = sorted(folder.glob("body*.html"))
    if not bodies:
        raise SystemExit(f"error: no body*.html or standalone.html in {folder}")
    css = base_css()
    if (folder / "style.css").exists():
        css += read(folder / "style.css")
    engine = "".join(read(SRC / "template" / name) for name in ("engine_pre.js", "wave_engine.js", "engine_post.js"))
    tail = "<script>\n" + read(folder / "data.js") + "\n</script>\n<script>\n" + engine + "\n</script>\n"
    return shell(g, g["slug"], css, "".join(read(b) for b in bodies), tail, folder, links)


def build_hub(links: Links) -> str:
    folder = SRC / "hub"
    tail = "<script>\n" + read(folder / "hub.js") + "\n</script>\n"
    return shell(HUB, "hub", base_css(), read(folder / "body.html"), tail, folder, links)


def publish_rewrite(text: str, on_hub: bool) -> str:
    """Point links that the page content itself carries at the online editions."""
    for g in present():
        text = text.replace(f'"guides/{g["slug"]}.html', '"' + g["online"])
        if not on_hub:
            text = re.sub(rf'href="{re.escape(g["slug"])}\.html', 'href="' + g["online"], text)
    return text.replace('"../index.html"', '"' + HUB["online"] + '"')


def outputs(online: bool = False) -> dict[Path, str]:
    pages = {ROOT / "guides" / f"{g['slug']}.html": build_guide(g, Links(False, online)) for g in present()}
    if has_hub():
        pages[ROOT / "index.html"] = build_hub(Links(True, online))
    if online:
        pages = {p: publish_rewrite(t, p.name == "index.html") for p, t in pages.items()}
    return pages


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true",
                        help="do not write; fail if any built page differs from src/")
    parser.add_argument("--publish", metavar="DIR",
                        help="write copies that link to the online editions into DIR (not committed)")
    args = parser.parse_args()

    if args.publish:
        out = Path(args.publish).resolve()
        out.mkdir(parents=True, exist_ok=True)
        for path, text in outputs(online=True).items():
            (out / path.name).write_text(text, encoding="utf-8", newline="\n")
            print(f"wrote {out / path.name}")
        return 0

    stale = []
    for path, text in outputs().items():
        rel = path.relative_to(ROOT)
        if args.check:
            if not path.exists() or read(path).replace("\r\n", "\n") != text:
                stale.append(str(rel))
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {rel} ({len(text.encode('utf-8')):,} bytes)")

    if args.check:
        if stale:
            print("out of date (run python tools/build.py):", *stale, sep="\n  ")
            return 1
        print(f"all {len(present()) + has_hub()} pages are up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
