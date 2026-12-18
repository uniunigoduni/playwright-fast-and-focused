---
name: pwf-browser
description: Token-optimized Playwright CLI wrapper (`pwf`) for fast, low-context browser automation on macOS, Linux, and Windows. Supports `pwf doctor` preflight, saved profile presets (`-p`), popup-free extension auth (`pwf auth set`), standalone Chrome (`--browser=chrome`), logged-in Chrome attach (`--extension=chrome`, `--cdp=chrome`), chained `do` macros, one-shot `open --find`, and clean PNG screenshot paths.
---

# pwf — Compact Browser Automation CLI (v1.5)

Use `pwf` instead of raw `playwright-cli` to keep tool output ~6–32× smaller while preserving 100% interaction accuracy.

## Critical Guardrails (NEVER Do These)

1. **NEVER run bare `playwright-cli install-browser`** — without arguments it downloads ~1.3 GB (Chromium + Firefox + WebKit + ffmpeg). Always run `pwf doctor` first; if system Chrome already exists, install nothing. Only on headless servers without Chrome, run `npx playwright-cli install-browser chromium`.
2. **NEVER use Linux external-extension JSON to install an extension into a specific profile** — Chrome on Linux injects it into the active/Default profile instead. To install Playwright Extension into a specific profile, open the Chrome Web Store URL with `google-chrome --profile-directory="<dir>" <store-url>` and ask the user to click **Add to Chrome**.
3. **NEVER call `pwf attach --extension` blindly when `extension_token: unset`** — without a token, Chrome shows a 30s approval popup that times out if the user isn't watching. Ask the user for the token once and save it with `pwf auth set <token>`, or warn the user right before running with `--wait-approval`.

## First-Time Setup & Diagnostics

```bash
# 1. Always run doctor first (checks system Chrome, profiles, extension, token)
pwf doctor

# 2. Optional: save Playwright Extension token once (chmod 600; auto-strips PLAYWRIGHT_MCP_EXTENSION_TOKEN= prefix)
pwf auth set <token>

# 3. Optional: save a default preset & lock allowed Chrome profile(s) so agents never touch other profiles
pwf profile add work --extension=chrome --profile-dir-name="Profile 2" --default --lock
pwf attach https://example.com   # auto-uses locked default profile; other profiles are blocked with !PROFILE_LOCKED
```

## Quick Reference

```bash
# Standalone headless Chrome (no extension required)
pwf -s=work open https://example.com

# One-shot open + grep (+/-2 lines, auto table-header preservation)
pwf -s=work open https://example.com/docs --find "p99 latency" --once  # auto-closes after output

# Attach to logged-in Chrome (auto-selects profile & runs in background by default; pass --foreground to focus)
pwf -s=work attach --extension=chrome https://example.com
pwf -s=work attach --extension=chrome --wait-approval https://example.com   # if no token
pwf -s=work attach --cdp=chrome https://example.com

# Chain form fills, selects, checkboxes, clicks, waits in ONE call
pwf -s=work do e4=Audio e5=15000 e7
pwf -s=work do e2="Taro Yamada" e4=Pro e5 e6

# Search cached full <main> text (0 browser calls)
pwf -s=work find "keyword"

# Screenshot -> prints exact absolute PNG path for MCP/agent image attachment
pwf -s=work shot
pwf -s=work shot /tmp/page.png --full-page

# Cleanup
pwf -s=work close      # standalone browser
pwf -s=work detach              # closes session tabs & detaches (default: no leftover tabs)
pwf -s=work attach --keep-tabs https://example.com  # keep tabs open on detach (e.g. login handoff)
```

## Output DSL Legend

- `@ <url> | <title>` — current page header
- `#` / `##` — headings
- `b[eN]Label` — button (`do eN` clicks)
- `l[eN]Label` — link (`do eN` clicks)
- `i[eN]Label=val` — text/number input (`do eN=value` fills)
- `s[eN]Label(Opt1|Opt2)` — select dropdown (`do eN=Opt1` selects)
- `c[eN]Label[x]` — checkbox/radio (`do eN` checks, `do eN=off` unchecks)
- `| a | b |` — compact pipe table (capped at 10 rows; `…+N` indicates more, use `find` or `snap --full`)
- `[DIALOG: ...]` — when a modal dialog is open, output automatically focuses on the dialog

## Virtual-Scroll Feeds (X / Infinite Lists)

- If `pwf snap` shows an unexpanded virtual-scroll container (e.g. X home timeline `generic "Timeline"`), switch immediately to `pwf eval` to extract `article` / item text directly.
- For multi-line scripts, pipe via stdin (`pwf -s=work eval - << 'EOF' ... EOF`) or `--file=script.js` to avoid shell quoting issues.
- Extension attach disables Chrome tab grouping by default (so no empty saved-group frames are left behind); pass `--tab-group` if you explicitly want a `pwf · <session>` tab group.
## Eco Mode (`--eco` / `pwf eco on|off`) — Opt-In Resource Blocking

Use `--eco` (alias `--lite`) on `pwf open` / `pwf attach`, or toggle mid-session with `pwf eco on|off|status`, to abort `image`, `media`, and `font` requests (via Playwright `route --abort`) plus major ad/tracker origins (`PLAYWRIGHT_MCP_BLOCKED_ORIGINS`). Stylesheets (`stylesheet`) are kept enabled so layout-dependent clicks, visibility checks, and CAPTCHAs remain intact.

```bash
pwf -s=crawl open --eco https://news.yahoo.co.jp/      # headless crawl with eco mode
pwf -s=crawl attach --eco https://gigazine.net/        # extension attach with eco mode
pwf -s=crawl eco off                                   # disable resource routes before CAPTCHA / screenshot
```

- **Why Eco Mode is opt-in (technical trade-off)**:
  - **Faster on ad/image-heavy news, media, and EC sites**: Blocking images/media/fonts and ad/tracker origins cuts Chrome network/decode load by ~1.6–3.1× and transfer size by up to ~97% (measured on Yahoo! News, GIGAZINE, Kakaku.com), while also trimming minor ad-injected DOM noise.
  - **Can be *slower* on high-request SPAs (e.g., X)**: Playwright's `route --abort` intercepts matching requests over a CDP `Fetch` round-trip per request. On request-heavy SPAs with many small XHR/image calls (measured +41% slower on `x.com/home`), CDP interception overhead outweighs the bandwidth saved. Route registration also adds ~1.5s one-time setup per session, so `--eco` pays off on multi-page news/EC crawls rather than single-page lookups.
  - **Never persists across sessions**: Eco Mode is strictly session-scoped (cleared on `close` / `detach` / `reset`) and logged (`eco: true/false`) in `~/.config/pwf/audit.jsonl`. Keep it **OFF** for form submissions, CAPTCHAs, visual inspections (`pwf shot`), or X/SPA browsing.

## Session Lifecycle & Focus Control

- **Keep `attach` alive during interactive conversations**: Reuse the attached session across turns with `pwf goto <url>` instead of running `pwf detach` after every turn. Detaching drops the active debugging session and, if no other tabs exist in that profile, closes the profile's last Chrome window.
- **When to call `pwf detach`**: Call `pwf detach` only (1) when browser work is explicitly finished, (2) when switching to another Chrome profile or unrelated task, or (3) on batch script exit (`trap 'pwf -s=<session> detach' EXIT`). Pass `--keep-tabs` to `pwf attach` (e.g., `pwf attach --keep-tabs <url>`) when you plan to hand a login/CAPTCHA page over to the user; otherwise the extension safely closes session tabs after detaching the debugger on `pwf detach`.
- **Preventing focus stealing on dedicated profiles**: Chromium ignores `--open-in-background` whenever it must create a brand-new window for a profile with 0 open windows. For a dedicated agent profile that normally has no other tabs, keep one background/minimized window open for that profile — `attach` → `goto` → `detach` will then run with zero focus steals and zero leftover tabs.
- **Avoid stealing focus mid-session**: Prefer reusing one tab via `pwf goto <url>` instead of switching tabs with `pwf tab <n>` (Playwright's `selectTab` calls `bringToFront()`). If the user is actively working in another Chrome window and click/input focus still interferes, run the task in an isolated headless session (`pwf open ...`) instead of attaching to their interactive Chrome window.

## Batch Processing Playbook (Multi-Page / Form Runs)

1. **Always set a timeout & cleanup trap**: Wrap batch scripts with `trap 'pwf -s=<session> detach' EXIT` and pass `--timeout=20000` on navigation/action calls so a slow site cannot hang the run. Use `pwf -s=<session> reset` to recover a stuck session.
2. **Audit trail with `PWF_RUN_ID`**: Export `PWF_RUN_ID="batch-$(date +%s)"` before a batch run. Prefer `pwf do` over raw `eval` for form fills/clicks — `pwf` logs every command, URL, and target ref to `~/.config/pwf/audit.jsonl` (chmod 600, values redacted) so you can inspect `pwf log 50` afterward.
3. **Skip CAPTCHAs immediately**: When `snap` prints `!HINT: CAPTCHA_DETECTED (...)`, stop and skip or hand off to the user (`pwf detach --keep-tabs`) instead of retrying.
4. **Custom dropdowns (`role="listbox"` / Google Forms / MUI)**: Do not assume `eN=Option` works on non-native `<select>` widgets. Use two explicit steps: `pwf do eN` (click to open) → `pwf snap` → `pwf do eM` (click the visible option).
5. **Chain navigation + actions in one call**: Use `pwf do goto:https://... wait:500 e2=Value e5` to cut process-spawn overhead during repetitive loops.
6. **Validation errors**: Look for `(invalid)` on inputs in `pwf snap` output right after submitting a form.
