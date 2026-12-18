<div align="center">

![pwf — Playwright Fast & Focused](./assets/hero.jpg)

# pwf — Playwright Fast & Focused

**Token-optimized browser automation CLI for AI agents.**

[![License: MIT](https://img.shields.io/badge/License-MIT-3fb950?style=for-the-badge)](./LICENSE)
[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-58a6ff?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Benchmark: 9/9 Pass](https://img.shields.io/badge/Benchmark-9%2F9%20(100%25)-bc8cff?style=for-the-badge)](#benchmarks)
[![GitHub Stars](https://img.shields.io/github/stars/uniunigoduni/playwright-fast-and-focused?style=for-the-badge&logo=github&color=f2cc60)](https://github.com/uniunigoduni/playwright-fast-and-focused/stargazers)

> **Zero-daemon, zero-LLM deterministic wrapper** — **6× smaller** tool output than `agent-browser`, **11× smaller** than `pinchtab`, and up to **32× smaller** than raw `@playwright/cli` — with **100% task completion** on fresh headless Chrome.

[Highlights](#highlights) · [Architecture](#architecture) · [Technical Design](#technical-design) · [Benchmarks](#benchmarks) · [Installation](#installation) · [Quick Start](#quick-start) · [Command Reference](#command-reference)

</div>

`pwf` (**Playwright Fast & Focused**) is a thin, zero-daemon wrapper around `@playwright/cli` designed through multi-stage empirical benchmarking. Instead of dumping tens of kilobytes of raw accessibility trees or forcing click-then-snapshot round trips on every form field, `pwf` strips page chrome, renders `<main>` and open dialogs into an ultra-terse 1-letter-prefix DSL, chains multi-step actions into a single shell call, supports one-shot keyword extraction with automatic table-header preservation, and enforces agent-first Chrome attach guardrails (`profile lock`, fail-fast auth, and virtual-scroll feed detection).

## Highlights

* **Ultra-compact `<main>` DSL** — Strips `banner`, `navigation`, `complementary`, and `contentinfo` landmarks, compresses interactive elements to `b[eN]`, `i[eN]`, `s[eN]`, `c[eN]`, `l[eN]`, and formats tables as clean Markdown pipe rows.
* **Dialog-first scoping** — When a modal (`dialog` / `alertdialog`) opens, `pwf` automatically scopes output to the dialog so background forms never pollute the context window.
* **1-call chained macros (`do`)** — Batch dropdown selections, text fills, checkboxes, clicks, key presses, and waits in a single command (`pwf do e4=Audio e5=15000 e7`) with automatic role detection.
* **One-shot `open --find` with table-header preservation** — Open long docs or articles and return only matching lines (`±2` context) in one round trip. If a match falls inside a table, `pwf` automatically prepends the table header row.
* **Flexible Chrome modes** — Runs standalone headless Chrome (`--browser=chrome`) by default, or attaches to an existing logged-in Chrome via Playwright Extension (`--extension=chrome`) or CDP (`--cdp=chrome`).
* **Agent-ready screenshots** — `pwf shot` writes a PNG and prints only `SCREENSHOT: /abs/path/to/file.png`, ready for direct image attachment in AI agents or MCP harnesses.

## Architecture

![How pwf Compresses Browser Automation for AI Agents](./assets/architecture.png)

```mermaid
flowchart LR
    Agent["AI Agent<br/>(Codex / Claude / Local LLM)"] -->|"1-call macro<br/>pwf do e4=Audio e5=15000 e7"| PWF["pwf Engine<br/>(bin/pwf.mjs)"]
    PWF -->|"exec batched steps"| CLI["@playwright/cli<br/>(Zero-Daemon)"]
    CLI -->|"--browser / --extension / --cdp"| Chrome["Chrome / Chromium"]
    Chrome -->|"Raw ARIA Snapshot (~22.4 KB)"| CLI
    CLI -->|"YAML Tree"| PWF
    PWF -->|"Strip Chrome + Dialog Focus +<br/>1-Letter DSL + Table Headers (~1.2 KB)"| Agent
```

## Technical Design

Most 2025–2026 AI browser CLIs (`agent-browser`, `pinchtab`, `brow`, `gstack`) run a dedicated background daemon or reimplement CDP control layers, while leaving snapshot compression to opt-in flags and requiring explicit action verbs on every step. `pwf` takes a different architectural path: a **single-file, zero-daemon, zero-LLM deterministic layer** (~1,700 LOC) directly over `@playwright/cli`.

### 1. Two-Tier Context Architecture (Lossy View + Lossless Local Index)

Aggressive truncation normally risks losing data on long pages, while full snapshots exhaust context windows. `pwf` separates **navigation state** from **data retrieval**:

* **Bounded default view:** Every snapshot strips boilerplate landmarks (`banner`, `navigation`, `complementary`, `contentinfo`), auto-scopes to open `dialog`/`alertdialog` modals, compresses interactive controls to 1-letter prefixes (`b`/`l`/`i`/`s`/`c`), converts ARIA tables to Markdown pipe rows, and caps repetitive lists/table rows at 10 items (`…+N`) and prose at 140 chars.
* **Lossless local cache:** Simultaneously, `pwf` persists the full, unclipped `<main>` DSL to `/tmp/pwf_state_<session>.json`. Running `pwf find <query>` searches that cache with **0 browser calls**, and `pwf open <url> --find <kw>` executes navigation + extraction in 1 round trip.
* **Table-header-preserving grep:** When a `find` match lands inside a Markdown pipe table (`| ... |`), `pwf` walks upward to the top of the table block and automatically prepends the header row so column semantics are never lost.

### 2. Role-Dispatched Chained Macros (`pwf do`)

Competing batch APIs (`agent-browser batch`, `pinchtab /actions`, `playwright-mcp`) require spelling out the action verb or field `type` on every step. Because `pwf` caches the `{ ref → ARIA role }` map from every snapshot, a single positional shell call:

```bash
pwf do e4=Audio e5=15000 e6=off e7 wait:300 press:Enter
```

automatically dispatches `select` (`combobox`/`listbox`), `fill` (`textbox`/`spinbutton`), `check`/`uncheck` (`checkbox`/`radio`/`switch`), and `click` (`button`/`link`)—suppressing intermediate snapshots and returning only the final compressed view (or failing fast with `!ERR(<ref>)` + current state if a step fails mid-chain).

### 3. Agent-First Chrome Attach Guardrails

Attaching coding agents to a user's real logged-in Chrome commonly breaks on approval popup timeouts, focus stealing, accidental multi-browser downloads, or touching the wrong profile. `pwf` encodes hard operational guardrails by default:

* **Fail-closed profile lock (`pwf profile lock`):** Blocks unauthorized Chrome profiles with `!PROFILE_LOCKED` before Playwright ever connects.
* **Zero-hang extension auth (`pwf auth set`):** Persists `PLAYWRIGHT_MCP_EXTENSION_TOKEN` (`chmod 600`) and fails fast with `!AUTH_REQUIRED` instead of hanging on Chrome's 30-second approval popup.
* **Background-first & single tab group:** Enables `PLAYWRIGHT_MCP_BACKGROUND=1` and reuses one `pwf · <session>` tab group by default to minimize focus stealing.
* **Download & virtualized-DOM guards:** `pwf doctor` / `install-browser` blocks accidental ~1.3 GB full-engine downloads when system Chrome exists, and snapshots automatically emit `!HINT:` when an unexpanded virtualized feed (e.g., X timelines) is detected, nudging the agent straight to `pwf eval`.

### Architectural Comparison vs. Competing Browser CLIs

| Capability | **`pwf`** | `agent-browser` | `pinchtab` | `@playwright/cli` |
| :--- | :---: | :---: | :---: | :---: |
| **Zero custom daemon** | Yes (thin wrapper) | No (Rust CDP daemon) | No (Go HTTP server) | Yes (native) |
| **Default `<main>` + dialog auto-scoping** | Yes | No (manual `-s`) | No (manual `--selector`) | No (manual ref) |
| **1-letter ARIA DSL + pipe tables** | Yes | No (standard tree) | No (flat full roles) | No (raw YAML) |
| **Role-dispatched 1-call CLI macro** | Yes (`do e4=Val e7`) | No (`batch` needs verbs) | No (HTTP only, typed) | No (`run-code` JS) |
| **0-call local grep + table headers** | Yes (`find` / `open --find`) | No (live locator / HTTP `read`) | No (live semantic find) | No (live daemon `find`) |
| **Chrome profile lock & popup fail-fast** | Yes | No | No | No |

### Intentional Trade-Offs & Escape Hatches

`pwf` optimizes for deterministic, low-token text/DOM workflows and pairs every aggressive default with an explicit escape hatch:

* **Controls outside `<main>`** (top-nav search, account menus, sidebars) → `pwf snap --all`
* **Full uncapped page / large lists** → `pwf snap --full`, `pwf find <kw>`, or `pwf eval`
* **Virtualized feeds / complex SPA state** → `pwf eval - << 'EOF' ... EOF` (auto-suggested via `!HINT:`)
* **Canvas / WebGL / visual inspection** → `pwf shot` (outputs `SCREENSHOT: <abs-path>` for multimodal agents)
* **Untrusted sites with modal overlays** → Because dialog-first scoping prioritizes `dialog`/`alertdialog`, use `pwf snap --all` when auditing untrusted pages that may inject deceptive modals.

## Benchmarks

![pwf vs. Competing AI Browser CLIs — Empirical Benchmark](./assets/benchmark.png)

All tools were evaluated end-to-end in real agent loops using `codex exec --json -c model_reasoning_effort="low"` against the **exact same fresh, isolated Google Chrome for Testing binary** (headless, ephemeral profile — no existing user Chrome was touched).

### Combined Leaderboard (9 Tasks: Suite A + Suite B)

![Head-to-Head Benchmark Comparison Table](./assets/comparison_table.png)

| Tool | Version | Pass Rate | Avg Tool Calls | Total Output Chars | Peak Single-Turn Chars | Model Output Tokens | Suite A (4 tasks) | Suite B (5 tasks) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`pwf`** | **1.0** | **9/9 (100%)** | **4.33** | **22,843** | **13,634** | **2,853** | **5,240** | 17,603 |
| `playwright-cli` | 0.1.26 | 9/9 (100%) | 5.33 | 133,455 | 22,707 | 3,339 | 123,486 | 9,969 |
| `agent-browser` | 0.45.0 | 9/9 (100%) | 7.33 | 137,631 | 16,277 | 3,807 | 128,313 | **9,318** |
| `pinchtab` | 0.15.2 | 9/9 (100%) | 9.22 | 252,590 | 20,260 | 4,987 | 101,985 | 150,605 |

**Key takeaways across all 9 tasks:**

* **vs. `vercel-labs/agent-browser`**: **83.4% fewer output chars** (6.0× smaller), **41% fewer tool calls** (4.33 vs. 7.33), and **25% fewer output tokens**.
* **vs. `microsoft/playwright-cli`**: **82.9% fewer output chars** (5.8× smaller) and **19% fewer tool calls**.
* **vs. `pinchtab/pinchtab`**: **91.0% fewer output chars** (11.1× smaller) and **53% fewer tool calls**.

### Per-Task Breakdown (Output Chars / Tool Calls)

![Per-Task Output Size Across All 9 Benchmarks](./assets/per_task_comparison.png)

* **Suite A (Web-App Fixtures)**: Pages with realistic navigation bars, sidebars, footers, filters, modals, tables, and long articles.
* **Suite B (Competitor Fixtures)**: Five official local fixture tasks taken directly from [`detrin/brow`](https://github.com/detrin/brow) (`large-snapshot`, `deep-wizard`, `form-validation-recovery`, `ecommerce-search`, `dynamic-content`).

| Task | Category | **`pwf`** | `agent-browser` | `pinchtab` | `playwright-cli` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `A1_shop` | E-commerce filter & sort | **1,959** (4) | 31,646 (5) | 41,261 (13) | 37,814 (3) |
| `A2_apply` | Multi-field form + modal | **1,009** (4) | 5,643 (5) | 28,015 (17) | 39,827 (11) |
| `A3_dashboard` | Table search & detail view | **1,673** (4) | 74,245 (28) | 7,896 (6) | 45,127 (11) |
| `A4_article` | Long article + perf table | **599** (2) | 16,779 (4) | 24,813 (5) | 718 (3) |
| `B1_large_snapshot` | 550-item stress list | 13,730 (3) | 1,915 (5) | 51,660 (10) | **1,235** (3) |
| `B2_deep_wizard` | 10-step registration wizard | **2,144** (12) | 3,203 (11) | 29,268 (16) | 4,707 (5) |
| `B3_validation_recovery` | Form error & recovery | **802** (4) | 2,138 (3) | 25,571 (8) | 2,019 (5) |
| `B4_ecommerce_search` | Catalog comparison | **751** (3) | 1,546 (3) | 22,823 (4) | 1,379 (4) |
| `B5_dynamic_content` | 2s async JS content load | **176** (3) | 516 (2) | 21,283 (4) | 629 (3) |

> **Note on `B1_large_snapshot`:** `pwf` won **8 out of 9 tasks** outright (totaling **9,113 chars** vs. `playwright-cli` 132,220, `agent-browser` 135,716, and `pinchtab` 200,930 — a 14.5× to 22.0× advantage). On `B1_large_snapshot`, `agent-browser` and `playwright-cli` used `eval` (listed in their prompts) to read items 100 and 500 via JavaScript, whereas `pwf`'s benchmark prompt omitted `eval` and the model ran `snap --full` instead of `find`. `pwf` natively supports both `pwf eval` and `pwf find` for large lists.

### Evolution Across Optimization Rounds (Suite A, 4 Tasks)

![Empirical Optimization Trajectory — 21 Variants Across 3 Stages](./assets/evolution.png)

| Stage / Variant | Pass Rate | Avg Calls | Total Output Chars | Peak Single-Turn Chars | Duration |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Baseline: `playwright-cli` (`v0_raw`) | 4/4 | 8.25 | 170,796 | 22,407 | 86s |
| Stage 1 Winner: `v3_main_compact` | 4/4 | 5.00 | 17,361 | 7,700 | 62s |
| Stage 2 #3: `r2_ultra_terse_dsl` | 4/4 | 2.75 | 9,638 | 3,807 | 63s |
| Stage 2 #1: `r2_one_shot_macro` | 4/4 | 2.75 | 7,945 | 3,445 | 62s |
| **Stage 3 Final: `pwf`** | **4/4** | **2.75** | **5,219** | **1,205** | **58s** |

On Suite A, `pwf` achieved a **96.9% reduction in total tool output** (32.7× smaller) and a **94.6% reduction in peak single-turn output** (18.6× smaller) compared to raw `@playwright/cli`, fitting comfortably inside 16K-context local models.

## Why `pwf` Is So Compact

### Before (`@playwright/cli` raw snapshot — ~22 KB on `/shop`)

```yaml
- banner:
  - navigation "Main Navigation":
    - link "Shop" [ref=e4]
    - link "Category 1" [ref=e8]
    # ... dozens of header, sidebar, and footer links ...
- main:
  - heading "Hardware Store" [level=1]
  - generic:
    - combobox "Category" [ref=e97]:
      - option "All" [selected]
      - option "Audio"
      ...
```

### After (`pwf open` — 1.2 KB on `/shop`)

```text
@ http://127.0.0.1:18765/shop | Shop - MegaPortal
# Hardware Store
s[e97]Category:(All|Audio|Display|Keyboard|Storage|Network|Cable)
i[e99]Max Price:
s[e101]Sort:(Featured|Price: Low to High|Rating: High to Low)
b[e102]Apply Filter
...
```

### One-Shot Table Extraction (`pwf open <url> --find "Mode-C"` — 592 chars)

```text
@ http://127.0.0.1:18765/article | Article - MegaPortal
| Mode | Latency (p50) | Latency (p95) | Latency (p99) | Memory |
| Mode-A | 4.2 ms | 11.8 ms | 24.5 ms | 48 MB |
| Mode-B | 3.1 ms | 8.9 ms | 19.2 ms | 64 MB |
| Mode-C | 1.8 ms | 4.7 ms | 13.4 ms | 52 MB |
```

## Installation

### Requirements

* Node.js 20+
* `@playwright/cli` installed locally in the repo or globally on `PATH`
* **Existing Google Chrome (recommended — no extra browser download needed)**
  * Only on headless servers without Chrome, install Chromium alone via `npx playwright-cli install-browser chromium` (avoid bare `playwright-cli install-browser`, which downloads ~1.3 GB including Firefox & WebKit).

### Setup

```bash
git clone https://github.com/uniunigoduni/playwright-fast-and-focused.git
cd playwright-fast-and-focused
npm install
chmod +x bin/pwf.mjs
mkdir -p ~/.local/bin
ln -sf "$(pwd)/bin/pwf.mjs" ~/.local/bin/pwf
```

`pwf` uses `#!/usr/bin/env node` and resolves `playwright-cli` automatically from `PW_CLI`, the adjacent `node_modules/.bin/playwright-cli`, or `PATH`, so it works identically on macOS, Linux (including Debian), and Windows.

## Quick Start

### Path A: Standalone Headless Chrome (No Extension Needed)

```bash
# 0. Verify system Chrome & environment (avoids redundant browser downloads)
pwf doctor

# 1. Open a URL in standalone headless Chrome
pwf -s=work open https://example.com

# 2. Open a long page and immediately extract matching lines (+/-2 context)
pwf -s=work open https://example.com/docs --find "p99 latency"

# 3. Chain form fills, dropdowns, checkboxes, clicks, and waits in ONE call
pwf -s=work do e4=Audio e5=15000 e7
pwf -s=work do e2="Taro Yamada" e4=Pro e5 e6

# 4. Search the cached full unclipped <main> (0 browser calls)
pwf -s=work find "keyword"

# 5. Take a screenshot (outputs only the absolute PNG path)
pwf -s=work shot
# -> SCREENSHOT: /tmp/pwf-shot-work-1797099756183.png

# 6. Clean up
pwf -s=work close
```

### Path B: Attach to Your Logged-In Chrome (Playwright Extension or CDP)

```bash
# 1. Inspect Chrome profiles, display names, extension status & token
pwf doctor

# 2. Save the Playwright Extension token once (stored in ~/.config/pwf/config.json, chmod 600)
#    Eliminates the 30s Chrome approval popup and WebSocket timeout races
pwf auth set <your-extension-token>

# 3. Save a short preset for your profile (optional; auto-selected if only 1 profile has the extension)
pwf profile add work --extension=chrome --profile-dir-name="Profile 2"

# 4. Open using your preset (automatically attaches & navigates)
pwf -p=work open https://example.com

# 5. Detach cleanly (keeps your Chrome window open)
pwf -p=work detach
```

## Command Reference

| Command | Description |
| :--- | :--- |
| `pwf doctor` | Inspect system Chrome, profile display names, extension & token status (run first) |
| `pwf auth set <token> \| status \| clear` | Save/manage `PLAYWRIGHT_MCP_EXTENSION_TOKEN` in `~/.config/pwf/config.json` (`0600`) |
| `pwf profile add <name> [opts] \| list \| rm` | Save named connection presets (`-p=<name>`) |
| `pwf open <url> [opts]` | Open URL in standalone Chrome (`--browser=chrome` default), or attach + navigate when `--extension` / `--cdp` is passed |
| `pwf attach [opts] [url]` | Attach to running Chrome via `--extension=chrome` or `--cdp=chrome` |
| `pwf goto <url> [--find kw]` | Navigate the current session to a new URL |
| `pwf do <steps...>` | Chain actions in one call (`e3=Val`, `e5`, `e6=off`, `wait:2000`, `press:Enter`); aliases: `run`, `act` |
| `pwf find <query>` | Grep cached full unclipped `<main>` (`±2` lines, auto table-header); alias: `grep` |
| `pwf snap [--full] [--all]` | Re-snapshot current page (`--full` unclipped, `--all` includes navigation/chrome) |
| `pwf shot [path] [--full-page] [eN]` | Save PNG screenshot and print `SCREENSHOT: <abs-path>`; alias: `screenshot` |
| `pwf eval <js\|-\|--file=p>` | Evaluate JS in the page context (inline, `-` stdin, or `--file=script.js`) |
| `pwf tabs` / `pwf tab <idx\|new\|close>` | List, switch, open, or close browser tabs |
| `pwf back` / `pwf reload` / `pwf press <key>` | History navigation and keyboard input |
| `pwf dialog <accept\|dismiss> [text]` | Handle native browser alert, confirm, or prompt dialogs |
| `pwf list` | List running browsers, sessions, and attachable Chrome profiles |
| `pwf close` / `pwf detach` | Close standalone browser or detach cleanly from attached Chrome |

### Key Options

* `-s, --session <name>` — Isolate browser state by session name (default: `default`, or preset name with `-p`)
* `-p, --preset <name>` — Use a saved profile preset from `~/.config/pwf/config.json` (use `pwf profile default` / `pwf profile lock` to pin and restrict allowed Chrome profiles)
* `--wait-approval` — Explicitly allow interactive 30s Chrome approval popup when token is unset
* `--foreground` — Focus Chrome window on `--extension` attach (`PLAYWRIGHT_MCP_BACKGROUND=1` is enabled by default so minimized windows stay in the background). Tip: if another Chrome window still loses focus during clicks or tab switches, reuse one tab with `pwf goto` or run standalone headless Chrome (`pwf open`); on Linux, your window manager's focus-stealing-prevention setting also helps.
* `--tab-group` / `--session-name=<name>` / `--keep-tabs` / `--close-tabs` — Control Chrome tab grouping and cleanup (tab grouping is off by default; `pwf detach` closes session tabs by default, pass `--keep-tabs` to leave tabs open)
* `--timeout=<ms>` — Abort slow commands cleanly (exit 124); use `pwf reset` to recover stuck sessions
* `pwf guide` / `pwf log [N]` — Print the bundled `SKILL.md` playbook or inspect redacted CLI audit logs (`~/.config/pwf/audit.jsonl`)
* `-v, --version` — Print installed `pwf` version
* `-f, --find <kw>` / `--once` — Combine with `open` for one-shot grep output and auto-close in 1 call
* `--browser=<name>` — `chrome` (default), `firefox`, `webkit`, `msedge`
* `--extension[=chrome]` / `--profile-dir-name=<dir>` — Attach via Playwright Chrome Extension
* `--cdp[=chrome|<url>]` — Attach via Chrome DevTools Protocol
* `--headed` / `--mobile` / `--persistent` / `--profile=<dir>` / `--config=<path>`

## Output DSL Legend

| Syntax | Meaning | Example `do` Step |
| :--- | :--- | :--- |
| `@ <url> \| <title>` | Current page header | — |
| `#` / `##` | Heading level | — |
| `b[eN]Label` | Button | `pwf do e7` |
| `l[eN]Label` | Link | `pwf do e12` |
| `i[eN]Label=val` | Text / number input | `pwf do e5=15000` |
| `s[eN]Label(A\|B)` | Select dropdown with options | `pwf do e4=Audio` |
| `c[eN]Label[x]` | Checkbox / radio (`[x]` = checked) | `pwf do e6` / `e6=off` |
| `\| a \| b \|` | Pipe table row (capped at 10 rows; `…+N` for more) | — |
| `[DIALOG: ...]` | Focused modal dialog view | — |

## Agent Skill Integration

Copy `SKILL.md` into your agent harness (`~/.codex/skills`, `~/.claude/skills`, or your custom skills repository) so coding agents automatically prefer batched `pwf do` calls and one-shot `open --find` queries.

## Benchmark Methodology

* **Hardware & OS**: Apple Silicon Mac mini (macOS), Node.js `v26.14.0`
* **Browser**: Identical fresh headless `Google Chrome for Testing` binary across all 4 tools (`--config` `executablePath` for `pwf` and `playwright-cli`, `AGENT_BROWSER_EXECUTABLE_PATH` for `agent-browser`, `browser.binary` for `pinchtab`)
* **Runner**: `codex exec --json -c model_reasoning_effort="low"`, measuring exact `command_execution` aggregated output characters, call counts, model output tokens, wall-clock latency, and deterministic ground-truth verification
* **Raw Results**: Stored in `bench/results/competitor_benchmark_summary.json` and `bench/results/codex_championship_summary.json`

## Support & Star History

<div align="center">

<a href="https://github.com/uniunigoduni/playwright-fast-and-focused">
  <img src="./assets/star-cta.svg" alt="Star pwf on GitHub" width="100%" />
</a>

<br />

[![Star this repo](https://img.shields.io/badge/⭐%20Star%20this%20repo-pwf-f2cc60?style=for-the-badge&logo=github)](https://github.com/uniunigoduni/playwright-fast-and-focused)

<!-- Tip: If api.star-history.com rate-limits unauthenticated requests, switch to github.com/marketplace/actions/star-history-action to render a static SVG in assets/. -->
<a href="https://www.star-history.com/#uniunigoduni/playwright-fast-and-focused&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=uniunigoduni/playwright-fast-and-focused&type=Date&theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=uniunigoduni/playwright-fast-and-focused&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=uniunigoduni/playwright-fast-and-focused&type=Date" width="100%" />
  </picture>
</a>

</div>

## License

[MIT](./LICENSE)
