# Changelog

All notable changes to the UCIe 3.0 Field Guides are recorded here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-11-30

### Added

- Every page now opens as an architecture desk: a command bar (**GO**, **LIGHT DESK**, **READ ALL**), a context strip, numbered tabs per section with read marks, a function directory of all guides on the left, and a context / interpretation panel on the right that explains whatever is selected.
- Tab 0 on every guide: an interactive block map with zoom (**−**, **+**, **FIT**, **1x**), pan, **LABELS** and **HIDE**, and a legend for command, data, return and management paths. Every box and arrow cites its spec section and page and links to the tab that explains it. The hub's tab 0 is a whole-stack map whose boxes open the guides.
- Command bar functions: guide codes (FDI, D2D, LTSM, …), `HUB`, `MAP`, tab numbers, `WHY` / `RULES` / `LIVE` / `QUIZ` / `REFS`, `NEXT` / `PREV`, `ALL` / `TABS`, `LIGHT` / `DARK`, `RESET READ`, `HELP`; keys `/`, `[`, `]` and Esc.
- Rule cards and signal-table rows can be clicked to show them in the context panel.
- Each tab is a bordered panel with a `NN / CODE / TAB` label, a bold headline, a summary and a TOP SPEC box (the spec section the tab cites most, worked out from its citations).
- A component inspector beside the block map on wide screens: path, kind, connections, explanation, key facts with amber lead terms, citation; with nothing selected, a clickable list of every component.
- `src/series.json`: one place for guide order, codes, chapters and panel text.
- `python tools/build.py --publish DIR` writes copies linked to the online editions.

### Changed

- Dark terminal look with IBM Plex Mono throughout (bold 700 for headlines); a light desk is one click away and is remembered.
- The guide introduction shows only on its first reading tab; panel titles are cyan, callouts amber-edged, filter chips dashed, and the function box has its label outside and GO as its own button.
- The navigation bar and the hub's layer-map section are replaced by the function directory and the stack map.
- `check_site.py` checks the function directory instead of the old navigation bar.
- Layout adapts below 1320 px and 980 px: on a phone the directory is a strip and the context panel a bottom sheet.

### Removed

- `<!-- @nav -->` markers in page sources; the `GUIDES` list in `build.py` (now `series.json`).

## [1.1.0] - 2026-11-16

### Added

- FDI guide: a "Test yourself" section with seven interview-style questions, so every guide now ends with a quiz.
- GitHub Actions workflow (`.github/workflows/ucie-field-guides.yml`) that runs `build.py --check` and `check_site.py` on pull requests and pushes to `main` that touch this folder.
- Project index in the repository root `README.md`.

### Changed

- Hub "Interview prep" card and README now say every guide has a quiz.
- `PROJECT_CONTEXT.md` updated after the merge of pull request #1.

## [1.0.0] - 2026-11-10

### Added

- Hub page (`index.html`) with a clickable layer map, guide list, reading paths, topic finder and spec notes.
- Eleven guides covering UCIe Specification Revision 3.0, Version 1.0:
  FDI, RDI, D2D Adapter, Link Training (LTSM), Logical PHY, Sideband, Protocol Mappings,
  Manageability & UDA, Registers & Discovery, Retimers & Compliance, and Electrical & UCIe-3D.
- Step-through waveform viewer with per-scenario column width.
- Interactive tools: flit-format byte map, format truth-table resolver, retrain resolver,
  byte-to-lane map, lane-repair grid, protocol × rate matrix, Link Status decoder,
  mailbox index calculator, retry-injection register builder, per-rate electrical lookup
  and UCIe-3D bundle-repair calculator.
- Shared navigation bar on every guide, generated at build time with relative links so the
  folder works offline.
- `tools/build.py` to regenerate the pages from `src/`, with a `--check` mode.
- `tools/check_site.py` for offline link, anchor, navigation and external-URL checks.
- Maintainer and agent handoff documents: `AGENTS.md` (with a `CLAUDE.md` import), `PROJECT_CONTEXT.md` and `docs/ARCHITECTURE.md`.

[1.1.0]: https://github.com/MAHANTHADEEKSHA-SB/self_practice_f/tree/main/ucie-field-guides
[1.0.0]: https://github.com/MAHANTHADEEKSHA-SB/self_practice_f/tree/fa6d19f/ucie-field-guides
