#!/usr/bin/env python3
"""Build the AXI Field Guides from src/ into index.html and guides/*.html.

    python tools/build.py           rebuild every published page
    python tools/build.py --check   exit 1 if a generated page is out of date

Maintainer option (not needed to use the guides):

    python tools/build.py --urls MAP.json --out DIR
        build every page into DIR/<key>/index.html, linking pages by the
        absolute URLs in MAP.json ({"key": "https://..."}) instead of
        relative paths. Used to publish each page on its own.

Standard library only. Each page is one self-contained HTML file; links
between pages are relative, so the folder works offline from file://.
"""
import argparse, html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")


def read(*parts):
    with open(os.path.join(SRC, *parts), encoding="utf-8") as f:
        return f.read()


CSS = read("template", "base.css.html")
ENGINE = read("template", "engine.js")
TERMINAL = read("template", "terminal.js")
SERIES = json.loads(read("series.json"))
BY_KEY = {g["key"]: g for g in SERIES}
GUIDES = [g for g in SERIES if g["key"] != "hub"]


class Linker:
    """Turns a guide key into an href, relative (repo) or absolute (published)."""

    def __init__(self, urls=None):
        self.urls = urls

    def href(self, frm, key):
        g = BY_KEY[key]
        if self.urls is not None:
            return self.urls.get(key)
        if not g["path"]:
            return None
        return os.path.relpath(g["path"], os.path.dirname(frm["path"]) or ".").replace(os.sep, "/")


def esc(s):
    return html.escape(s, quote=True)


def chrome(g, link):
    """Command bar, status strip, directory and context panel for page g."""
    here = g["key"]
    pub = [x for x in GUIDES if link.href(g, x["key"])]
    hub = link.href(g, "hub") or "#"
    num = GUIDES.index(g) + 1 if here != "hub" else 0

    status = [("SPEC", "IHI 0022 L · 27 AUG 2025"), ("CH", g["ch"]), ("COMPARE", "H.c · AXI3/AXI4")]
    status.append(("GUIDE", f"{num:02d} / {len(GUIDES)}") if num else ("PUBLISHED", f"{len(pub)} / {len(GUIDES)}"))
    st = "".join(f'<span><b>{esc(k)}</b> {esc(v)}</span>' for k, v in status)
    st += '<span class="ok">REFERENCE MODE / STUDY NOTES · VERIFY AT CITED PAGE</span>'

    items = []
    for i, x in enumerate(SERIES):
        u = link.href(g, x["key"])
        n = f"{i:02d}"
        inner = f'<i>{n}</i><b>{esc(x["mn"])}</b><span>{esc(x["name"])}</span>'
        if x["key"] == here:
            items.append(f'<li><a class="here" aria-current="page" href="#top">{inner}</a></li>')
        elif u:
            items.append(f'<li><a href="{esc(u)}">{inner}</a></li>')
        else:
            items.append(f'<li><span class="soon" title="coming soon">{inner}<em>SOON</em></span></li>')
    directory = (
        '<aside class="fdir" aria-label="Guide directory"><div class="ph">FUNCTION DIRECTORY</div>'
        f'<ol>{"".join(items)}</ol></aside>'
    )

    fn_list = "".join(f'<option value="{esc(x["mn"])}">{esc(x["name"])}</option>' for x in SERIES if link.href(g, x["key"]) or x["key"] == here)
    mnems = " · ".join(x["mn"] for x in pub[:6]) + " · HELP"
    routes = {x["mn"]: link.href(g, x["key"]) for x in SERIES if link.href(g, x["key"])}
    routes["HUB"] = hub
    top = f"""<a id="top"></a>
<div class="dock">
  <div class="cmdbar">
    <a class="brand" href="{esc(hub)}">AXI <span>// PROTOCOL TERMINAL</span></a>
    <form class="fn" id="fn" autocomplete="off" role="search">
      <label for="fn-in">FUNCTION &gt;</label>
      <input id="fn-in" list="fn-list" spellcheck="false" placeholder="{esc(mnems)}" aria-describedby="fn-msg">
      <datalist id="fn-list">{fn_list}<option value="HELP">Commands</option><option value="LIGHT">Light desk</option></datalist>
      <button type="submit">GO</button>
    </form>
    <button class="kb" id="desk" type="button" aria-pressed="false">LIGHT DESK</button>
  </div>
  <div class="status" id="status">{st}<span class="msg" id="fn-msg" role="status" aria-live="polite"></span></div>
</div>
<div class="help" id="help" hidden>
  <div class="ph">HELP / FUNCTIONS</div>
  <p>Type a code and press <b>GO</b> or Enter. Press <span class="kbd">/</span> to jump to the function bar.</p>
  <table class="nostack"><tbody>
    <tr><td><b>CHAN</b> … <b>DVM</b></td><td>open a guide (codes in the directory)</td></tr>
    <tr><td><b>HUB</b></td><td>all guides, request map, spec notes</td></tr>
    <tr><td><b>4</b> or <b>SIGNALS</b></td><td>jump to a section of this page</td></tr>
    <tr><td><b>LIVE</b> · <b>QUIZ</b> · <b>REFS</b></td><td>waveforms, questions, spec index</td></tr>
    <tr><td><b>LIGHT</b> / <b>DARK</b></td><td>switch desk colours</td></tr>
  </tbody></table>
</div>
<script>window.AXI_TERM = {json.dumps({"routes": routes, "here": here, "mn": g["mn"], "ch": g["ch"], "published": len(pub), "total": len(GUIDES)})};</script>"""
    ctx = """<aside class="ctx" aria-label="Context">
  <div class="ph">CONTEXT / INTERPRETATION</div>
  <dl class="kv" id="ctx-kv"></dl>
  <div class="ph">COLOUR KEY</div>
  <ul class="key">
    <li><i style="background:var(--lp)"></i>Manager drives</li>
    <li><i style="background:var(--pl)"></i>Subordinate drives</li>
    <li><i style="background:var(--sb)"></i>credits, properties, notes</li>
  </ul>
  <div class="ph">SOURCE TAGS</div>
  <ul class="tags">
    <li><span class="kind spec">Spec</span>stated in the spec</li>
    <li><span class="kind derived">Derived</span>worked out from rules</li>
    <li><span class="kind illus">Illustrative</span>example values</li>
    <li><span class="kind bg">Background</span>practice, not spec</li>
  </ul>
</aside>"""
    return top, directory, ctx


def tidy(body):
    """Terminal-style section numbers: '4 · Signals' -> '04 /' prefix."""
    body = re.sub(r"<h2>(\d+) · ", lambda m: f'<h2><span class="sn">{int(m.group(1)):02d} /</span> ', body)
    nav = re.search(r'<nav class="toc".*?</nav>', body, re.S)
    if nav:
        fixed = re.sub(r'">(\d+) · ', lambda m: f'"><b>{m.group(1)}</b> ', nav.group(0))
        body = body.replace(nav.group(0), fixed)
    return body


def render(g, link):
    key = g["key"]
    d = ("guides", key)
    meta = json.loads(read(*d, "meta.json"))
    links = {x["key"]: {"name": x["name"], "url": link.href(g, x["key"])} for x in SERIES}
    body = read(*d, "content.html").replace("{{SERIES}}", "")
    body = tidy(body)
    if key != "hub":
        pub = [x for x in GUIDES if link.href(g, x["key"]) or x["key"] == key]
        i = [x["key"] for x in pub].index(key)
        pg = '<div class="wrap"><nav class="pager" aria-label="Guides">'
        if i > 0:
            p = pub[i - 1]
            pg += f'<a class="pv" href="{esc(link.href(g, p["key"]))}"><small>← Previous · {esc(p["mn"])}</small><strong>{esc(p["name"])}</strong></a>'
        if i < len(pub) - 1:
            n = pub[i + 1]
            pg += f'<a class="nx" href="{esc(link.href(g, n["key"]))}"><small>Next · {esc(n["mn"])} →</small><strong>{esc(n["name"])}</strong></a>'
        pg += f'<a class="all" href="{esc(link.href(g, "hub") or "#")}">HUB · all guides and the request map</a></nav></div>'
        assert body.count("</main>") == 1, key
        body = body.replace("</main>", pg + "</main>")
    for k, v in links.items():
        body = body.replace("{{URL:" + k + "}}", v["url"] or "#")
    sj = json.dumps(links)
    body = body.replace("{{SERIES_JSON}}", sj)

    # Lift the section tabs out so they span the whole desk.
    nav = re.search(r'<nav class="toc".*?</nav>', body, re.S)
    tabs = nav.group(0) if nav else ""
    if nav:
        body = body.replace(tabs, "")
    top, directory, ctx = chrome(g, link)

    def opt(name):
        p = os.path.join(SRC, *d, name)
        return read(*d, name) if os.path.exists(p) else ""

    data = opt("data.js").replace("{{SERIES_JSON}}", sj)
    extra = opt("extra.js")
    extra_tag = f"<script>{extra}</script>" if extra else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>{esc(meta["title"])}</title>
<script>try {{ if (localStorage.getItem("axi-desk") === "light") document.documentElement.setAttribute("data-desk", "light"); }} catch (e) {{}}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400&family=IBM+Plex+Sans+Condensed:wght@400;500;600&display=swap" rel="stylesheet">
{CSS}
</head>
<body class="term">
{top}
{tabs}
<div class="desk">
{directory}
<div class="pane">
{body}
</div>
{ctx}
</div>
<script>
{data}
</script>
<script>
{ENGINE}
</script>
{extra_tag}
<script>
{TERMINAL}
</script>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="exit 1 if a generated page is out of date")
    ap.add_argument("--urls", help="JSON map of key to absolute URL (publishing build)")
    ap.add_argument("--out", help="output directory for a publishing build")
    a = ap.parse_args()

    if a.urls:
        if not a.out:
            ap.error("--urls needs --out")
        with open(a.urls, encoding="utf-8") as f:
            link = Linker(json.load(f))
        for g in SERIES:
            if not link.href(g, g["key"]):
                continue
            dest = os.path.join(a.out, g["key"], "index.html")
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            page = render(g, link)
            with open(dest, "w", encoding="utf-8", newline="\n") as f:
                f.write(page)
            print(f"{dest}  {len(page):,} bytes")
        return

    link = Linker()
    stale = []
    for g in SERIES:
        if not g["path"]:
            continue
        page = render(g, link)
        dest = os.path.join(ROOT, g["path"])
        if a.check:
            old = open(dest, encoding="utf-8").read() if os.path.exists(dest) else None
            if old != page:
                stale.append(g["path"])
        else:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "w", encoding="utf-8", newline="\n") as f:
                f.write(page)
            print(f"{g['path']}  {len(page):,} bytes")
    if stale:
        print("Out of date (run python tools/build.py):", ", ".join(stale))
        sys.exit(1)
    if a.check:
        print("All generated pages match src/.")


if __name__ == "__main__":
    main()
