#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __realDir = path.dirname(fs.realpathSync(__filename));

function resolvePwCli() {
  if (process.env.PW_CLI && fs.existsSync(process.env.PW_CLI)) {
    const p = process.env.PW_CLI;
    if (/\.(c|m)?js$/i.test(p)) return { cmd: process.execPath, prefixArgs: [p], shell: false, label: p };
    return { cmd: p, prefixArgs: [], shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(p), label: p };
  }
  const localJs = path.resolve(__realDir, '..', 'node_modules', '@playwright', 'cli', 'playwright-cli.js');
  if (fs.existsSync(localJs)) {
    return { cmd: process.execPath, prefixArgs: [localJs], shell: false, label: localJs };
  }
  const binName = process.platform === 'win32' ? 'playwright-cli.cmd' : 'playwright-cli';
  const localBin = path.resolve(__realDir, '..', 'node_modules', '.bin', binName);
  if (fs.existsSync(localBin)) {
    return { cmd: localBin, prefixArgs: [], shell: process.platform === 'win32', label: localBin };
  }
  return { cmd: 'playwright-cli', prefixArgs: [], shell: process.platform === 'win32', label: 'playwright-cli' };
}

const PW = resolvePwCli();

let ACTIVE_TIMEOUT_MS = 0;

function spawnPw(args, options = {}) {
  const { noExitOnTimeout = false, ...spawnOpts } = options;
  const timeout = spawnOpts.timeout ?? (ACTIVE_TIMEOUT_MS > 0 ? ACTIVE_TIMEOUT_MS : undefined);
  const res = spawnSync(PW.cmd, [...PW.prefixArgs, ...args], {
    shell: PW.shell,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
    ...(timeout ? { timeout } : {}),
    ...spawnOpts,
  });
  if (res.error && res.error.code === 'ETIMEDOUT') {
    res.timedOut = true;
    res.timeoutMs = timeout || ACTIVE_TIMEOUT_MS;
    if (!noExitOnTimeout) {
      console.error(`!TIMEOUT: command exceeded ${res.timeoutMs}ms (run 'pwf reset' if the session is stuck).`);
      process.exit(124);
    }
  }
  return res;
}
function resolveVersion() {
  try {
    const pkgPath = path.resolve(__realDir, '..', 'package.json');
    return JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || '1.5.1';
  } catch {
    return '1.5.1';
  }
}
const PWF_VERSION = resolveVersion();
const MAX_PROSE = 140;
const MAX_ITEMS = 10;
const MAX_OPTS = 8;
const MAX_FIND_LINES = 36;

const STRIP_LANDMARKS = new Set(['banner', 'navigation', 'complementary', 'contentinfo']);
const INPUT_ROLES = new Set(['textbox', 'searchbox', 'spinbutton', 'textarea']);
const SELECT_ROLES = new Set(['combobox', 'listbox']);
const CHECK_ROLES = new Set(['checkbox', 'radio', 'switch']);
const LIST_ITEM_ROLES = new Set(['listitem', 'article', 'option', 'treeitem']);

const HELP_TEXT = `pwf - Compact token-optimized wrapper for @playwright/cli (v1.5.1)

Usage:
  pwf [-s=<session>] [-p=<preset>] <command> [args...] [options]

Setup & Diagnostics (Agent-First):
  doctor                  Check Chrome, profiles, extension & token (run FIRST!)
  guide | skill           Print full agent playbook (SKILL.md)
  log [N|clear]           Show recent CLI audit log entries (values redacted)
  auth set <token>        Save PLAYWRIGHT_MCP_EXTENSION_TOKEN to ~/.config/pwf/config.json
  auth status | clear     Show or clear saved extension token
  profile add <name> ...  Save connection preset (--default, --lock)
  profile default <n|dir> Set default profile for bare 'pwf attach <url>'
  profile lock <dir...>   Restrict attach to allowed Chrome profile(s) only
  profile unlock          Remove profile lock restriction
  profile list | rm <n>   List or remove saved presets

Session & Connection:
  open <url> [opts]       Open URL in standalone Chrome (default --browser=chrome)
                          or attach+goto if --extension[=chrome] / --cdp[=chrome|<url>] / -p=<preset>
  attach [opts] [url]     Attach to running Chrome (--extension=chrome | --cdp=chrome)
  goto <url> [--find kw]  Navigate current session to URL
  list                    List running browsers, sessions & Chrome profiles
  eco [on|off|status]     Toggle opt-in Eco Mode (abort image/media/font + ad/tracker requests)
  detach [--keep-tabs]    Detach cleanly (extension closes session tabs after debugger detach by default)
  close                   Close browser session
  reset                   Accept blocking dialog, close tabs, detach/close & clear state

Inspect & Search:
  snap [--full] [--all]   Re-snapshot current page (--full unclipped, --all incl. nav)
  find <query>            Grep cached full <main> text (+/-2 lines, 0 browser calls)
  shot [path] [--full-page] [eN]
                          Save PNG screenshot & print absolute path (for agent/MCP image attachments)

Act (Chained Macro):
  do <step>...            Chain steps in 1 call (aliases: run, act):
                            e3=Val      select option or fill input (auto-detected)
                            e5          click button/link or check checkbox
                            e6=off      uncheck checkbox
                            goto:<url>  navigate to URL inside chained do
                            wait:300    sleep ms
                            press:Enter press keyboard key
  press <key>             Press a keyboard key
  eval <js|-|--file=p>    Evaluate JS expression (or '-' stdin / --file=script.js)
  back | reload           History navigation
  tabs | tab <idx|new|close>
                          List or switch/open/close tabs
  dialog <accept|dismiss> [text]
                          Handle browser alert/confirm/prompt

Options:
  -s, --session <name>    Session name (default: default, or preset name with -p)
  -p, --preset <name>     Use saved profile preset from ~/.config/pwf/config.json
  -f, --find <kw>         With open/goto: immediately return grep hits (+/-2 lines)
  --once                  With open: auto-close (or detach) right after printing output (1-call read)
  --eco, --lite           With open/attach: opt-in Eco Mode (abort image/media/font + ad/tracker origins)
  --browser=<name>        chrome (default), firefox, webkit, msedge
  --extension[=chrome]    Attach via Playwright Chrome Extension (auto-selects profile if unique)
  --wait-approval         Allow interactive Chrome approval popup when token is unset
  --foreground            Focus Chrome window on --extension attach (default: background)
  --tab-group             Enable Chrome tab grouping on --extension attach (default: no tab group)
  --timeout=<ms>          Abort command if it exceeds <ms> milliseconds (exit 124)
  --keep-tabs             With attach/open --extension: keep session tabs open on disconnect (e.g. login handoff)
  --close-tabs            Also set PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT=1 on attach (auto-close even on crash)
  --session-name=<name>   Custom tab group title (default: "pwf · <session>")
  -v, --version           Print pwf version
  --cdp[=chrome|<url>]    Attach via Chrome DevTools Protocol (remote-debugging)
  --profile-dir-name=<d>  Chrome profile directory name (with --extension)
  --headed | --mobile | --persistent | --profile=<dir> | --config=<path>

Output DSL:
  # Heading | b[eN]Btn | l[eN]Link | i[eN]Input=val | s[eN]Sel(A|B) | c[eN]Chk[x] | | a | b |

Tip: Run 'pwf guide' for the full agent playbook (batch rules, custom dropdowns, virtual-scroll tips).`;

function parseArgs(argv) {
  const opts = {
    session: 'default',
    sessionExplicit: false,
    preset: null,
    browser: null,
    extension: null,
    cdp: null,
    profileDirName: null,
    config: null,
    profile: null,
    headed: false,
    mobile: false,
    persistent: false,
    full: false,
    all: false,
    fullPage: false,
    waitApproval: false,
    foreground: false,
    noTabGroup: false,
    closeTabs: false,
    sessionName: null,
    evalFile: null,
    find: null,
    version: false,
    help: false,
  };
  const pos = [];

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { opts.help = true; continue; }
    if (a === '-v' || a === '--version') { opts.version = true; continue; }
    if (a.startsWith('-s=')) { opts.session = a.slice(3); opts.sessionExplicit = true; continue; }
    if (a === '-s' || a === '--session') { opts.session = argv[++i] || opts.session; opts.sessionExplicit = true; continue; }
    if (a.startsWith('--session=')) { opts.session = a.slice(10); opts.sessionExplicit = true; continue; }
    if (a.startsWith('-p=')) { opts.preset = a.slice(3); continue; }
    if (a === '-p' || a === '--preset') { opts.preset = argv[++i] || null; continue; }
    if (a.startsWith('--preset=')) { opts.preset = a.slice(9); continue; }

    if (a.startsWith('--browser=')) { opts.browser = a.slice(10); continue; }
    if (a === '--browser') { opts.browser = argv[++i] || 'chrome'; continue; }

    if (a === '--extension') { opts.extension = 'chrome'; continue; }
    if (a.startsWith('--extension=')) { opts.extension = a.slice(12) || 'chrome'; continue; }

    if (a === '--cdp') { opts.cdp = 'chrome'; continue; }
    if (a.startsWith('--cdp=')) { opts.cdp = a.slice(6) || 'chrome'; continue; }

    if (a.startsWith('--profile-dir-name=')) { opts.profileDirName = a.slice(19); continue; }
    if (a === '--profile-dir-name') { opts.profileDirName = argv[++i] || null; continue; }

    if (a.startsWith('--config=')) { opts.config = a.slice(9); continue; }
    if (a === '--config') { opts.config = argv[++i] || null; continue; }

    if (a.startsWith('--profile=')) { opts.profile = a.slice(10); continue; }
    if (a === '--profile') { opts.profile = argv[++i] || null; continue; }

    if (a === '-f' || a === '--find') { opts.find = argv[++i] || ''; continue; }
    if (a.startsWith('--find=')) { opts.find = a.slice(7); continue; }

    if (a === '--headed') { opts.headed = true; continue; }
    if (a === '--mobile') { opts.mobile = true; continue; }
    if (a === '--persistent') { opts.persistent = true; continue; }
    if (a === '--full') { opts.full = true; continue; }
    if (a === '--all') { opts.all = true; continue; }
    if (a === '--full-page') { opts.fullPage = true; continue; }
    if (a === '--wait-approval') { opts.waitApproval = true; continue; }
    if (a === '--foreground') { opts.foreground = true; continue; }
    if (a === '--no-tab-group') { opts.noTabGroup = true; continue; }
    if (a === '--tab-group') { opts.tabGroup = true; continue; }
    if (a.startsWith('--timeout=')) { opts.timeoutMs = parseInt(a.slice(10), 10) || 0; continue; }
    if (a === '--timeout') { opts.timeoutMs = parseInt(argv[++i], 10) || 0; continue; }
    if (a === '--once') { opts.once = true; continue; }
    if (a === '--eco' || a === '--lite') { opts.eco = true; continue; }
    if (a === '--close-tabs') { opts.closeTabs = true; continue; }
    if (a === '--keep-tabs') { opts.keepTabs = true; continue; }
    if (a === '--default') { opts.setDefault = true; continue; }
    if (a === '--lock') { opts.setLock = true; continue; }
    if (a === '--clear') { opts.clearFlag = true; continue; }
    if (a.startsWith('--session-name=')) { opts.sessionName = a.slice(15); continue; }
    if (a === '--session-name') { opts.sessionName = argv[++i] || null; continue; }
    if (a.startsWith('--file=')) { opts.evalFile = a.slice(7); continue; }
    if (a === '--file') { opts.evalFile = argv[++i] || null; continue; }

    pos.push(a);
  }
  return { opts, pos };
}

function stateFile(session) {
  const safe = String(session || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(os.tmpdir(), `pwf_state_${safe}.json`);
}

function loadState(session) {
  try {
    return JSON.parse(fs.readFileSync(stateFile(session), 'utf8'));
  } catch {
    return { roles: {}, lines: [], url: '', title: '' };
  }
}

function saveState(session, state) {
  try {
    const prev = loadState(session);
    const merged = prev && prev.attachMeta && !state.attachMeta ? { ...state, attachMeta: prev.attachMeta } : state;
    fs.writeFileSync(stateFile(session), JSON.stringify(merged), 'utf8');
  } catch {}
}

function saveAttachMeta(session, attachMeta) {
  const prev = loadState(session);
  saveState(session, { ...prev, attachMeta });
}

const CONFIG_DIR = path.join(os.homedir(), '.config', 'pwf');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');
const AUDIT_LOG_FILE = path.join(CONFIG_DIR, 'audit.jsonl');
const SKILL_FILE = path.resolve(__realDir, '..', 'SKILL.md');

function appendAuditLog(entry) {
  const flag = process.env.PWF_AUDIT_LOG;
  if (flag === '0' || flag === 'false') return;
  try {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    const record = {
      ts: new Date().toISOString(),
      runId: process.env.PWF_RUN_ID || null,
      ...entry,
    };
    fs.appendFileSync(AUDIT_LOG_FILE, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
    try { fs.chmodSync(AUDIT_LOG_FILE, 0o600); } catch {}
    // Keep audit log bounded (~2 MB max -> trim to last 2000 lines)
    try {
      const st = fs.statSync(AUDIT_LOG_FILE);
      if (st.size > 2 * 1024 * 1024) {
        const lines = fs.readFileSync(AUDIT_LOG_FILE, 'utf8').split('\n').filter(Boolean);
        fs.writeFileSync(AUDIT_LOG_FILE, lines.slice(-2000).join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
      }
    } catch {}
  } catch {}
}

function handleLog(rest) {
  const sub = rest[0] || '20';
  if (sub === 'clear' || sub === 'rm') {
    try { fs.rmSync(AUDIT_LOG_FILE, { force: true }); } catch {}
    console.log('cleared audit log');
    process.exit(0);
  }
  if (!fs.existsSync(AUDIT_LOG_FILE)) {
    console.log(`(no audit log yet at ${AUDIT_LOG_FILE})`);
    process.exit(0);
  }
  const n = Math.max(1, Math.min(500, parseInt(sub, 10) || 20));
  const lines = fs.readFileSync(AUDIT_LOG_FILE, 'utf8').split(/\r?\n/).filter(Boolean);
  for (const l of lines.slice(-n)) console.log(l);
  process.exit(0);
}

function handleGuide() {
  if (!fs.existsSync(SKILL_FILE)) {
    console.error(`SKILL.md not found at ${SKILL_FILE}`);
    process.exit(1);
  }
  console.log(fs.readFileSync(SKILL_FILE, 'utf8'));
  process.exit(0);
}

function loadUserConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return {
      extensionToken: typeof raw.extensionToken === 'string' ? raw.extensionToken : null,
      profiles: raw.profiles && typeof raw.profiles === 'object' ? raw.profiles : {},
      defaultProfile: typeof raw.defaultProfile === 'string' && raw.defaultProfile.trim() ? raw.defaultProfile.trim() : null,
      allowedProfiles: Array.isArray(raw.allowedProfiles) ? raw.allowedProfiles.filter((x) => typeof x === 'string' && x.trim()) : [],
    };
  } catch {
    return { extensionToken: null, profiles: {}, defaultProfile: null, allowedProfiles: [] };
  }
}

function saveUserConfig(cfg) {
  fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  try { fs.chmodSync(CONFIG_FILE, 0o600); } catch {}
}

function normalizeExtensionToken(raw) {
  if (!raw) return '';
  let t = String(raw).trim();
  t = t.replace(/^export\s+/i, '').trim();
  t = t.replace(/^PLAYWRIGHT_MCP_EXTENSION_TOKEN\s*=\s*/i, '').trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

function getExtensionTokenInfo() {
  if (process.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN) {
    const t = normalizeExtensionToken(process.env.PLAYWRIGHT_MCP_EXTENSION_TOKEN);
    if (t) return { token: t, source: 'env' };
  }
  const cfg = loadUserConfig();
  if (cfg.extensionToken) {
    const t = normalizeExtensionToken(cfg.extensionToken);
    if (t) return { token: t, source: 'config' };
  }
  const legacyFile = path.join(CONFIG_DIR, 'extension-token');
  try {
    if (fs.existsSync(legacyFile)) {
      const t = normalizeExtensionToken(fs.readFileSync(legacyFile, 'utf8'));
      if (t) return { token: t, source: 'extension-token' };
    }
  } catch {}
  return { token: null, source: null };
}

function detectSystemChrome() {
  let candidates;
  if (process.platform === 'darwin') {
    candidates = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ];
  } else if (process.platform === 'win32') {
    const pf = process.env.PROGRAMFILES || 'C:\\Program Files';
    const pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates = [
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ];
  } else {
    candidates = [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    ];
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  if (process.platform === 'win32') {
    for (const bin of ['chrome.exe', 'msedge.exe']) {
      const r = spawnSync('where', [bin], { encoding: 'utf8' });
      const first = (r.stdout || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
      if (r.status === 0 && first && fs.existsSync(first)) return first;
    }
  } else {
    for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
      const r = spawnSync('which', [bin], { encoding: 'utf8' });
      if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
    }
  }
  return null;
}

function getChromeUserDataDir() {
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Google', 'Chrome');
  }
  if (process.platform === 'linux') {
    const p1 = path.join(os.homedir(), '.config', 'google-chrome');
    if (fs.existsSync(p1)) return p1;
    const p2 = path.join(os.homedir(), '.config', 'chromium');
    if (fs.existsSync(p2)) return p2;
    return p1;
  }
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localApp, 'Google', 'Chrome', 'User Data');
  }
  return null;
}

function hasPlaywrightExtension(profilePath) {
  const extRoot = path.join(profilePath, 'Extensions');
  if (!fs.existsSync(extRoot)) return false;
  let extIds = [];
  try { extIds = fs.readdirSync(extRoot); } catch { return false; }
  for (const id of extIds) {
    if (id === 'mmlmfjhmonkocbjadbfplnigmagldckm') return true;
    const idDir = path.join(extRoot, id);
    let vers = [];
    try { vers = fs.readdirSync(idDir); } catch { continue; }
    for (const v of vers) {
      const mf = path.join(idDir, v, 'manifest.json');
      if (!fs.existsSync(mf)) continue;
      try {
        const data = JSON.parse(fs.readFileSync(mf, 'utf8'));
        const name = String(data.name || '').toLowerCase();
        const desc = String(data.description || '').toLowerCase();
        if (name.includes('playwright') || desc.includes('playwright mcp')) return true;
      } catch {}
    }
  }
  return false;
}

let CHROME_PROFILES_TCC_BLOCKED = false;

function discoverChromeProfiles() {
  CHROME_PROFILES_TCC_BLOCKED = false;
  const userDataDir = getChromeUserDataDir();
  if (!userDataDir || !fs.existsSync(userDataDir)) return [];
  if (process.platform === 'darwin') {
    // macOS TCC (App Data Protection) can block readdirSync on Chrome's User Data dir
    // indefinitely when running headless/background without Full Disk Access.
    const probe = spawnSync(
      process.execPath,
      ['-e', 'require("fs").readdirSync(process.argv[1]);', userDataDir],
      { timeout: 1500, stdio: 'ignore' }
    );
    if ((probe.error && probe.error.code === 'ETIMEDOUT') || probe.signal) {
      CHROME_PROFILES_TCC_BLOCKED = true;
      return [];
    }
    if (probe.status !== 0) return [];
  }
  const profiles = [];
  const localStatePath = path.join(userDataDir, 'Local State');
  let infoCache = {};
  try {
    const ls = JSON.parse(fs.readFileSync(localStatePath, 'utf8'));
    infoCache = (ls.profile && ls.profile.info_cache) || {};
  } catch {}

  const dirs = new Set(Object.keys(infoCache));
  try {
    for (const entry of fs.readdirSync(userDataDir)) {
      if (entry === 'Default' || /^Profile \d+$/.test(entry)) dirs.add(entry);
    }
  } catch {}

  for (const dir of [...dirs].sort()) {
    const full = path.join(userDataDir, dir);
    if (!fs.existsSync(full)) continue;
    const meta = infoCache[dir] || {};
    const displayName = meta.name || meta.shortcut_name || dir;
    const extInstalled = hasPlaywrightExtension(full);
    profiles.push({ dir, displayName, extInstalled });
  }
  return profiles;
}

function applyPreset(opts) {
  if (!opts.preset) return;
  const cfg = loadUserConfig();
  const p = cfg.profiles[opts.preset];
  if (!p) {
    console.error(`!ERR: Unknown preset "${opts.preset}". Run "pwf profile list" to see saved presets.`);
    process.exit(1);
  }
  if (!opts.sessionExplicit) opts.session = opts.preset;
  if (!opts.extension && !opts.cdp && !opts.browser) {
    if (p.extension) opts.extension = p.extension;
    if (p.cdp) opts.cdp = p.cdp;
    if (p.browser) opts.browser = p.browser;
  }
  if (!opts.profileDirName && p.profileDirName) opts.profileDirName = p.profileDirName;
  if (!opts.config && p.config) opts.config = p.config;
  if (!opts.headed && p.headed) opts.headed = true;
  if (!opts.foreground && p.foreground) opts.foreground = true;
  if (!opts.noTabGroup && p.noTabGroup) opts.noTabGroup = true;
  if (!opts.tabGroup && !opts.noTabGroup && p.tabGroup) opts.tabGroup = true;
  if (!opts.closeTabs && p.closeTabs) opts.closeTabs = true;
  if (!opts.keepTabs && !opts.closeTabs && p.keepTabs) opts.keepTabs = true;
  if (!opts.sessionName && p.sessionName) opts.sessionName = p.sessionName;
}

function resolveExtensionAttachGuards(opts, url) {
  if (!opts.extension) return;
  const cfg = loadUserConfig();
  let profiles = null;
  const getProfiles = () => (profiles ?? (profiles = discoverChromeProfiles()));

  if (!opts.profileDirName) {
    if (cfg.defaultProfile) {
      const defPreset = cfg.profiles[cfg.defaultProfile];
      if (defPreset && defPreset.profileDirName) {
        opts.profileDirName = defPreset.profileDirName;
        if (!opts.sessionExplicit && !opts.preset) opts.session = cfg.defaultProfile;
        if (!opts.foreground && defPreset.foreground) opts.foreground = true;
        if (!opts.noTabGroup && defPreset.noTabGroup) opts.noTabGroup = true;
        if (!opts.closeTabs && defPreset.closeTabs) opts.closeTabs = true;
        if (!opts.sessionName && defPreset.sessionName) opts.sessionName = defPreset.sessionName;
      } else {
        opts.profileDirName = cfg.defaultProfile;
      }
    } else if (cfg.allowedProfiles.length === 1) {
      opts.profileDirName = cfg.allowedProfiles[0];
    } else {
      const withExt = getProfiles().filter((p) => p.extInstalled);
      if (withExt.length === 1) {
        opts.profileDirName = withExt[0].dir;
      } else if (withExt.length > 1) {
        console.error('!PROFILE_REQUIRED: Multiple Chrome profiles have Playwright Extension installed:');
        for (const p of withExt) console.error(`  - --profile-dir-name="${p.dir}"  (${p.displayName})`);
        console.error('Specify --profile-dir-name="<dir>" or save a preset with `pwf profile add <alias> --extension=chrome --profile-dir-name="<dir>"`.');
        process.exit(2);
      }
    }
  }

  if (cfg.allowedProfiles.length > 0) {
    if (!opts.profileDirName || !cfg.allowedProfiles.includes(opts.profileDirName)) {
      console.error(`!PROFILE_LOCKED: Profile "${opts.profileDirName || '(unspecified)'}" is blocked by config.`);
      console.error(`Allowed Chrome profile(s): ${cfg.allowedProfiles.join(', ')}`);
      console.error('Do NOT touch other profiles. Run `pwf attach <url>` (uses locked/default profile) or `pwf profile unlock` if intentional.');
      process.exit(2);
    }
  }

  const { token } = getExtensionTokenInfo();
  if (!token && !opts.waitApproval) {
    const matched = getProfiles().find((p) => p.dir === opts.profileDirName);
    const targetDesc = matched ? `${matched.dir} (${matched.displayName})` : (opts.profileDirName || 'default Chrome profile');
    const dirFlag = opts.profileDirName ? ` --profile-dir-name="${opts.profileDirName}"` : '';
    const urlPart = url ? ` ${url}` : '';
    console.error(`!AUTH_REQUIRED: PLAYWRIGHT_MCP_EXTENSION_TOKEN is not set (target: ${targetDesc}).`);
    console.error('Running attach without a token triggers a 30s "Allow" popup in Chrome that times out if the user is not ready.');
    console.error('Option 1 (recommended, zero future popups): Ask the user for the token from the Playwright Extension icon, then run:');
    console.error('  pwf auth set <token>');
    console.error('Option 2 (one-time popup): Tell the user to click "Allow" in Chrome NOW, then run:');
    console.error(`  pwf -s=${opts.session} attach --extension=${opts.extension}${dirFlag} --wait-approval${urlPart}`);
    process.exit(2);
  }
}

function handleDoctor() {
  const chromePath = detectSystemChrome();
  const profiles = discoverChromeProfiles();
  const { source: tokenSource } = getExtensionTokenInfo();
  const cfg = loadUserConfig();
  const pwVerRes = spawnPw(['--version']);
  const pwVer = pwVerRes.status === 0 ? (pwVerRes.stdout || '').trim() : 'not found';

  console.log(`node: ${process.version}`);
  console.log(`playwright-cli: ${PW.label} (${pwVer})`);
  if (chromePath) {
    console.log(`browser: OK (${chromePath}) — DO NOT run playwright-cli install-browser`);
  } else {
    console.log('browser: MISSING — run `playwright-cli install-browser chromium` (NOT bare install-browser)');
  }
  console.log(`extension_token: ${tokenSource ? `set (${tokenSource})` : 'unset'}`);

  if (cfg.defaultProfile) {
    console.log(`default_profile: ${cfg.defaultProfile}`);
  }
  if (cfg.allowedProfiles.length > 0) {
    console.log(`profile_lock: ${cfg.allowedProfiles.join(', ')} (other Chrome profiles are blocked)`);
  }

  const visibleProfiles = cfg.allowedProfiles.length > 0
    ? profiles.filter((p) => cfg.allowedProfiles.includes(p.dir))
    : profiles;
  if (visibleProfiles.length > 0) {
    console.log('chrome_profiles:');
    for (const p of visibleProfiles) {
      console.log(`  - ${p.dir} | ${p.displayName} | extension=${p.extInstalled ? 'installed' : 'none'}`);
    }
    const hiddenCount = profiles.length - visibleProfiles.length;
    if (hiddenCount > 0) {
      console.log(`  (${hiddenCount} other profile(s) hidden by profile_lock)`);
    }
  } else if (CHROME_PROFILES_TCC_BLOCKED) {
    console.log('chrome_profiles: blocked by macOS TCC (grant Full Disk Access / App Data permission to inspect Chrome profiles; saved presets still work)');
  } else {
    console.log('chrome_profiles: none detected');
  }

  const presetNames = Object.keys(cfg.profiles || {});
  if (presetNames.length > 0) {
    console.log('saved_presets:');
    for (const name of presetNames) {
      const p = cfg.profiles[name];
      const mode = p.extension ? `--extension=${p.extension}` : (p.cdp ? `--cdp=${p.cdp}` : `--browser=${p.browser || 'chrome'}`);
      const pd = p.profileDirName ? ` --profile-dir-name="${p.profileDirName}"` : '';
      console.log(`  - ${name}: ${mode}${pd}`);
    }
  }

  const withExt = profiles.filter((p) => p.extInstalled);
  if (withExt.length > 0 && !tokenSource) {
    console.log('next_step: Run `pwf auth set <token>` (from Playwright Extension icon) to enable popup-free attach.');
  } else if (cfg.defaultProfile || cfg.allowedProfiles.length === 1) {
    const target = cfg.defaultProfile || cfg.allowedProfiles[0];
    console.log(`next_step: Ready! Logged-in (${target}): \`pwf attach <url>\` | Standalone headless: \`pwf open <url>\``);
  } else if (withExt.length === 1) {
    console.log(`next_step: Ready! Standalone: \`pwf open <url>\` | Logged-in (${withExt[0].displayName}): \`pwf attach --extension=chrome <url>\``);
  } else if (chromePath) {
    console.log('next_step: Ready for standalone headless mode: `pwf open https://example.com`');
  }
  if (fs.existsSync(SKILL_FILE)) {
    console.log(`skill_guide: ${SKILL_FILE} (run \`pwf guide\` before batch runs)`);
  }
  console.log(`audit_log: ${AUDIT_LOG_FILE} (set PWF_AUDIT_LOG=0 to disable)`);
  process.exit(0);
}

function handleAuth(rest) {
  const sub = rest[0] || 'status';
  if (sub === 'set') {
    const raw = rest.slice(1).join(' ');
    const token = normalizeExtensionToken(raw);
    if (!token) {
      console.error('Usage: pwf auth set <token>');
      process.exit(1);
    }
    const cfg = loadUserConfig();
    cfg.extensionToken = token;
    saveUserConfig(cfg);
    console.log(`saved extension token (${token.length} chars) to ${CONFIG_FILE} (chmod 600)`);
    process.exit(0);
  }
  if (sub === 'clear' || sub === 'rm' || sub === 'unset') {
    const cfg = loadUserConfig();
    cfg.extensionToken = null;
    saveUserConfig(cfg);
    console.log('cleared saved extension token');
    process.exit(0);
  }
  const { token, source } = getExtensionTokenInfo();
  if (token) {
    console.log(`extension_token: set (${source})`);
  } else {
    console.log('extension_token: unset');
  }
  process.exit(0);
}

function handleProfile(opts, rest) {
  const sub = rest[0] || 'list';
  const cfg = loadUserConfig();
  if (sub === 'add' || sub === 'set') {
    const name = rest[1];
    if (!name) {
      console.error('Usage: pwf profile add <name> [--extension=chrome] [--profile-dir-name="Profile 2"] [--cdp=chrome]');
      process.exit(1);
    }
    const entry = {};
    if (opts.extension) entry.extension = opts.extension;
    if (opts.cdp) entry.cdp = opts.cdp;
    if (opts.browser) entry.browser = opts.browser;
    if (opts.profileDirName) entry.profileDirName = opts.profileDirName;
    if (opts.config) entry.config = opts.config;
    if (opts.headed) entry.headed = true;
    if (opts.foreground) entry.foreground = true;
    if (opts.noTabGroup) entry.noTabGroup = true;
    if (opts.tabGroup) entry.tabGroup = true;
    if (opts.closeTabs) entry.closeTabs = true;
    if (opts.keepTabs) entry.keepTabs = true;
    if (opts.sessionName) entry.sessionName = opts.sessionName;
    if (!entry.extension && !entry.cdp && !entry.browser) entry.extension = 'chrome';
    cfg.profiles[name] = entry;
    if (opts.setDefault) cfg.defaultProfile = name;
    if (opts.setLock && entry.profileDirName) {
      cfg.allowedProfiles = [entry.profileDirName];
    }
    saveUserConfig(cfg);
    console.log(`saved preset "${name}": ${JSON.stringify(entry)}`);
    if (opts.setDefault) console.log(`default_profile: ${cfg.defaultProfile}`);
    if (opts.setLock && entry.profileDirName) console.log(`profile_lock: ${cfg.allowedProfiles.join(', ')}`);
    console.log(`usage: pwf -p=${name} open https://example.com`);
    process.exit(0);
  }
  if (sub === 'default') {
    const target = rest.slice(1).join(' ').trim();
    if (opts.clearFlag || target === 'none' || target === 'clear') {
      cfg.defaultProfile = null;
      saveUserConfig(cfg);
      console.log('cleared default_profile');
      process.exit(0);
    }
    if (!target) {
      console.log(`default_profile: ${cfg.defaultProfile || '(unset)'}`);
      process.exit(0);
    }
    cfg.defaultProfile = target;
    saveUserConfig(cfg);
    console.log(`default_profile: ${cfg.defaultProfile}`);
    process.exit(0);
  }
  if (sub === 'lock') {
    const rawTargets = rest.slice(1).filter(Boolean);
    if (rawTargets.length === 0) {
      console.error('Usage: pwf profile lock "<Profile Dir or Preset>" [...]');
      process.exit(1);
    }
    const resolved = [];
    for (const t of rawTargets) {
      const preset = cfg.profiles[t];
      const dir = (preset && preset.profileDirName) ? preset.profileDirName : t;
      if (!resolved.includes(dir)) resolved.push(dir);
    }
    cfg.allowedProfiles = resolved;
    if (resolved.length === 1 && !cfg.defaultProfile) {
      cfg.defaultProfile = rawTargets[0];
    }
    saveUserConfig(cfg);
    console.log(`profile_lock: ${cfg.allowedProfiles.join(', ')}`);
    if (cfg.defaultProfile) console.log(`default_profile: ${cfg.defaultProfile}`);
    process.exit(0);
  }
  if (sub === 'unlock') {
    cfg.allowedProfiles = [];
    saveUserConfig(cfg);
    console.log('profile_lock: unlocked (all Chrome profiles allowed)');
    process.exit(0);
  }
  if (sub === 'rm' || sub === 'remove' || sub === 'delete') {
    const name = rest[1];
    if (!name || !cfg.profiles[name]) {
      console.error(`preset not found: ${name || '(none)'}`);
      process.exit(1);
    }
    delete cfg.profiles[name];
    saveUserConfig(cfg);
    console.log(`removed preset "${name}"`);
    process.exit(0);
  }
  if (cfg.defaultProfile) console.log(`default_profile: ${cfg.defaultProfile}`);
  if (cfg.allowedProfiles.length > 0) console.log(`profile_lock: ${cfg.allowedProfiles.join(', ')}`);
  const names = Object.keys(cfg.profiles || {});
  if (names.length === 0) {
    console.log('(no saved presets — add one with `pwf profile add <name> --extension=chrome --profile-dir-name="Profile 2"`)');
  } else {
    for (const n of names) {
      console.log(`${n}: ${JSON.stringify(cfg.profiles[n])}`);
    }
  }
  process.exit(0);
}

function runPw(session, args, extraEnv = null, pwOpts = null) {
  const fullArgs = session ? [`-s=${session}`, ...args] : args;
  const env = { ...process.env, ...(extraEnv || {}) };
  const { token } = getExtensionTokenInfo();
  if (token && !env.PLAYWRIGHT_MCP_EXTENSION_TOKEN) {
    env.PLAYWRIGHT_MCP_EXTENSION_TOKEN = token;
  }
  if (env.PLAYWRIGHT_MCP_BACKGROUND === undefined) {
    env.PLAYWRIGHT_MCP_BACKGROUND = '1';
  }
  return spawnPw(fullArgs, {
    cwd: process.cwd(),
    env,
    ...(pwOpts || {}),
  });
}

function unquote(s) {
  if (!s) return '';
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return t.replace(/\s+/g, ' ').trim();
}

function parseNodeLine(raw) {
  const m = raw.match(/^(\s*)-\s+(.*)$/);
  if (!m) return null;
  const indent = m[1].length;
  let body = m[2].trim();

  // Unwrap YAML single-quoted node headers (Playwright quotes lines containing `: `)
  if (body.startsWith("'")) {
    let idx = 1;
    while (idx < body.length) {
      if (body[idx] === "'") {
        if (body[idx + 1] === "'") { idx += 2; continue; }
        break;
      }
      idx++;
    }
    if (idx < body.length && body[idx] === "'") {
      body = body.slice(1, idx).replace(/''/g, "'") + body.slice(idx + 1);
    }
  }

  if (body.startsWith('/')) {
    const km = body.match(/^\/([a-zA-Z0-9_-]+):\s*(.*)$/);
    return { indent, metaKey: km ? km[1] : 'meta', metaVal: km ? unquote(km[2]) : '', children: [] };
  }

  if (body.startsWith('text:')) {
    return { indent, role: 'text', name: '', value: unquote(body.slice(5)), ref: null, attrs: {}, children: [] };
  }

  const roleMatch = body.match(/^([a-zA-Z][a-zA-Z0-9_-]*)(.*)$/);
  if (!roleMatch) {
    return { indent, role: 'text', name: '', value: unquote(body), ref: null, attrs: {}, children: [] };
  }

  const role = roleMatch[1].toLowerCase();
  let rest = roleMatch[2].trim();
  let name = '';
  let value = '';
  let ref = null;
  const attrs = {};

  if (rest.startsWith('"')) {
    let idx = 1;
    while (idx < rest.length) {
      if (rest[idx] === '\\') { idx += 2; continue; }
      if (rest[idx] === '"') break;
      idx++;
    }
    name = unquote(rest.slice(0, idx + 1));
    rest = rest.slice(idx + 1).trim();
  }

  let bracketDepth = 0;
  let colonIdx = -1;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ':' && bracketDepth === 0) {
      colonIdx = i;
      break;
    }
  }
  if (colonIdx !== -1) {
    value = unquote(rest.slice(colonIdx + 1));
    rest = rest.slice(0, colonIdx).trim();
  }

  const attrRe = /\[([^\]]+)\]/g;
  let am;
  while ((am = attrRe.exec(rest)) !== null) {
    const token = am[1].trim();
    const eq = token.indexOf('=');
    if (eq === -1) {
      attrs[token] = true;
    } else {
      const k = token.slice(0, eq).trim();
      const v = token.slice(eq + 1).trim();
      if (k === 'ref') ref = v;
      else attrs[k] = v;
    }
  }

  return { indent, role, name, value, ref, attrs, children: [] };
}

function parseYamlTree(yamlText) {
  const root = { indent: -1, role: 'root', name: '', value: '', ref: null, attrs: {}, children: [] };
  const stack = [root];

  for (const raw of yamlText.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const node = parseNodeLine(raw);
    if (!node) continue;

    while (stack.length > 1 && stack[stack.length - 1].indent >= node.indent) {
      stack.pop();
    }
    const parent = stack[stack.length - 1];
    if (node.metaKey) {
      if (node.metaKey === 'placeholder' && !parent.name && node.metaVal) {
        parent.attrs.placeholder = node.metaVal;
      }
      continue;
    }
    parent.children.push(node);
    stack.push(node);
  }
  return root;
}

function extractSnapshotAndMeta(rawOutput, cwd) {
  let url = '';
  let title = '';
  const urlM = rawOutput.match(/Page URL:\s*(.+)/i);
  if (urlM) url = urlM[1].trim();
  const titleM = rawOutput.match(/Page Title:\s*(.+)/i);
  if (titleM) title = titleM[1].trim();

  const linkM = rawOutput.match(/\[Snapshot\]\(([^)]+\.ya?ml)\)/i);
  if (linkM) {
    const abs = path.resolve(cwd, linkM[1]);
    if (fs.existsSync(abs)) {
      return { url, title, yaml: fs.readFileSync(abs, 'utf8') };
    }
  }

  const blockM = rawOutput.match(/```yaml\n([\s\S]*?)```/);
  if (blockM) {
    return { url, title, yaml: blockM[1] };
  }

  return { url, title, yaml: null };
}

function extractError(rawOutput) {
  const m = rawOutput.match(/###\s+Error\s*\n([\s\S]*?)(?=\n###\s+|\s*$)/i);
  if (m) return m[1].trim().split('\n').slice(0, 3).join(' | ');
  const errLine = rawOutput.split('\n').find((l) => /error:/i.test(l));
  return errLine ? errLine.trim() : '';
}

function collectScopedRoots(tree, includeAll) {
  if (includeAll) return tree.children;

  const mains = [];
  const formsOutsideMain = [];
  const dialogs = [];
  const alerts = [];

  function walk(node, insideMain) {
    for (const ch of node.children) {
      if (ch.role === 'dialog' || ch.role === 'alertdialog') {
        dialogs.push(ch);
      } else if (ch.role === 'alert') {
        if (!insideMain) alerts.push(ch);
      } else if (ch.role === 'main') {
        mains.push(ch);
        walk(ch, true);
      } else if (ch.role === 'form' && !insideMain) {
        formsOutsideMain.push(ch);
        walk(ch, false);
      } else if (!STRIP_LANDMARKS.has(ch.role)) {
        walk(ch, insideMain);
      }
    }
  }

  walk(tree, false);

  // Dialog-first focus: if a modal dialog is open, focus strictly on dialog (+ alerts)
  if (dialogs.length > 0) {
    return [...dialogs, ...alerts];
  }
  if (mains.length > 0 || formsOutsideMain.length > 0 || alerts.length > 0) {
    return [...mains, ...formsOutsideMain, ...alerts];
  }
  return tree.children.filter((c) => !STRIP_LANDMARKS.has(c.role));
}

function clipText(str, clip) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clip || s.length <= MAX_PROSE) return s;
  return s.slice(0, MAX_PROSE).trimEnd() + '…';
}

function labelOf(node) {
  return (node.name || node.attrs.placeholder || node.value || '').replace(/\s+/g, ' ').trim();
}

function collectOptions(node) {
  const opts = [];
  function walk(n) {
    for (const ch of n.children) {
      if (ch.role === 'option') {
        const lbl = labelOf(ch);
        if (lbl) opts.push(lbl);
      } else {
        walk(ch);
      }
    }
  }
  walk(node);
  return opts;
}

function collectPlainText(node) {
  const parts = [];
  if (node.value) parts.push(node.value);
  else if (node.name && (node.role === 'text' || node.role === 'paragraph' || node.role === 'strong' || node.role === 'emphasis' || node.role === 'code' || node.role === 'time' || node.role === 'status' || node.role === 'img')) {
    parts.push(node.name);
  }
  for (const ch of node.children) {
    const t = collectPlainText(ch);
    if (t) parts.push(t);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function registerRoles(node, roles) {
  if (node.ref && node.role) roles[node.ref] = node.role;
  for (const ch of node.children) registerRoles(ch, roles);
}

function renderControl(node) {
  const ref = node.ref ? `[${node.ref}]` : '';
  const lbl = labelOf(node);
  const dis = node.attrs.disabled ? '(disabled)' : '';
  const inv = node.attrs.invalid ? '(invalid)' : '';

  if (node.role === 'button') {
    const text = lbl || collectPlainText(node);
    return `b${ref}${text}${dis}`;
  }
  if (node.role === 'link') {
    const text = lbl || collectPlainText(node);
    return `l${ref}${text}${dis}`;
  }
  if (INPUT_ROLES.has(node.role)) {
    const val = node.value ? `=${node.value}` : '';
    return `i${ref}${lbl}${val}${inv}${dis}`;
  }
  if (SELECT_ROLES.has(node.role)) {
    const opts = collectOptions(node);
    let optStr = '';
    if (opts.length > 0) {
      const shown = opts.slice(0, MAX_OPTS);
      const extra = opts.length > MAX_OPTS ? `|…+${opts.length - MAX_OPTS}` : '';
      optStr = `(${shown.join('|')}${extra})`;
    }
    const val = node.value ? `=${node.value}` : '';
    return `s${ref}${lbl}${val}${optStr}${inv}${dis}`;
  }
  if (CHECK_ROLES.has(node.role)) {
    const chk = node.attrs.checked ? '[x]' : '';
    return `c${ref}${lbl}${chk}${inv}${dis}`;
  }
  return null;
}

function renderCellInline(cell) {
  const tokens = [];
  function walk(n) {
    const ctrl = renderControl(n);
    if (ctrl) { tokens.push(ctrl); return; }
    if (n.role === 'text') { if (n.value) tokens.push(n.value); return; }
    if (n.children.length === 0) {
      const t = n.value || n.name;
      if (t) tokens.push(t);
      return;
    }
    if (n.value) tokens.push(n.value);
    for (const ch of n.children) walk(ch);
  }
  if (cell.children.length === 0) {
    const t = cell.value || cell.name;
    if (t) tokens.push(t);
  } else {
    for (const ch of cell.children) walk(ch);
  }
  return tokens.join(' ').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
}

function collectTableRows(tableNode) {
  const rows = [];
  function walk(n) {
    for (const ch of n.children) {
      if (ch.role === 'row') rows.push(ch);
      else if (ch.role === 'rowgroup') walk(ch);
    }
  }
  walk(tableNode);
  return rows;
}

function hasInteractiveDescendant(node) {
  for (const ch of node.children) {
    if (
      ch.role === 'button' || ch.role === 'link' ||
      INPUT_ROLES.has(ch.role) || SELECT_ROLES.has(ch.role) || CHECK_ROLES.has(ch.role)
    ) return true;
    if (hasInteractiveDescendant(ch)) return true;
  }
  return false;
}

function tryRenderInlineBlock(node, opts) {
  let complex = false;
  function check(n) {
    for (const ch of n.children) {
      if (ch.role === 'table' || ch.role === 'list' || ch.role === 'heading' || ch.role === 'dialog') {
        complex = true;
        return;
      }
      check(ch);
    }
  }
  check(node);
  if (complex) return null;

  if (node.children.length === 0) {
    const t = node.value || node.name;
    return t ? clipText(t, opts.clip) : '';
  }

  const parts = [];
  function walk(n) {
    const ctrl = renderControl(n);
    if (ctrl) { parts.push(ctrl); return; }
    if (n.role === 'text') {
      if (n.value) parts.push(clipText(n.value, opts.clip));
      return;
    }
    if (n.children.length === 0) {
      const t = n.value || n.name;
      if (t && n.role !== 'img') parts.push(clipText(t, opts.clip));
      return;
    }
    if (n.value) parts.push(clipText(n.value, opts.clip));
    for (const ch of n.children) walk(ch);
  }
  for (const ch of node.children) walk(ch);
  const joined = parts.filter(Boolean).join(' · ');
  return joined ? clipText(joined, opts.clip && parts.length === 1) : '';
}

function renderNode(node, out, opts) {
  if (!opts.includeAll && STRIP_LANDMARKS.has(node.role)) return;

  if (node.role === 'dialog' || node.role === 'alertdialog') {
    out.push(`[DIALOG${node.name ? `: ${node.name}` : ''}]`);
    renderChildren(node.children, out, opts);
    return;
  }
  if (node.role === 'alert') {
    const txt = node.value || node.name || collectPlainText(node);
    if (txt) out.push(`[ALERT] ${clipText(txt, opts.clip)}`);
    if (node.children.length > 0 && !txt) renderChildren(node.children, out, opts);
    return;
  }

  if (node.role === 'heading') {
    const lvl = Math.min(6, Math.max(1, parseInt(node.attrs.level || '1', 10) || 1));
    const txt = node.name || node.value || collectPlainText(node);
    if (txt) out.push(`${'#'.repeat(lvl)} ${clipText(txt, opts.clip)}`);
    return;
  }

  const ctrl = renderControl(node);
  if (ctrl) { out.push(ctrl); return; }

  if (node.role === 'img' && node.ref && node.attrs.cursor === 'pointer' && node.name) {
    out.push(`b[${node.ref}]${clipText(node.name, opts.clip)}`);
    return;
  }

  if (node.role === 'generic' && node.ref && node.attrs.cursor === 'pointer' && !hasInteractiveDescendant(node)) {
    const hasNamedImg = (function findNamedImg(n) {
      for (const ch of n.children) {
        if (ch.role === 'img' && ch.name) return true;
        if (findNamedImg(ch)) return true;
      }
      return false;
    })(node);
    if (hasNamedImg) {
      const iconText = labelOf(node) || collectPlainText(node);
      if (iconText && iconText.length <= 60) {
        out.push(`b[${node.ref}]${clipText(iconText, opts.clip)}`);
        return;
      }
    }
  }

  if (node.role === 'table' || node.role === 'grid') {
    const rows = collectTableRows(node);
    let dataCount = 0;
    let skipped = 0;
    for (const row of rows) {
      const cells = row.children.filter((c) =>
        c.role === 'columnheader' || c.role === 'rowheader' || c.role === 'cell' || c.role === 'gridcell'
      );
      const isHeader = cells.length > 0 && cells.every((c) => c.role === 'columnheader');
      if (!isHeader) {
        dataCount++;
        if (opts.cap && dataCount > MAX_ITEMS) { skipped++; continue; }
      }
      if (cells.length > 0) {
        const vals = cells.map((c) => clipText(renderCellInline(c), opts.clip));
        out.push(`| ${vals.join(' | ')} |`);
      } else if (row.name) {
        out.push(`| ${clipText(row.name, opts.clip)} |`);
      }
    }
    if (skipped > 0) out.push(`…+${skipped}`);
    return;
  }

  if (node.role === 'text') {
    const t = clipText(node.value || node.name, opts.clip);
    if (t) out.push(t);
    return;
  }

  if (node.role === 'paragraph') {
    if (!hasInteractiveDescendant(node)) {
      const t = clipText(node.value || node.name || collectPlainText(node), opts.clip);
      if (t) out.push(t);
      return;
    }
  }

  if (node.role === 'listitem' || node.role === 'article') {
    const line = tryRenderInlineBlock(node, opts);
    if (line !== null) {
      if (line) out.push(line);
      return;
    }
  }

  if (node.children.length === 0) {
    const t = clipText(node.value || node.name, opts.clip);
    if (t && node.role !== 'img' && node.role !== 'separator') out.push(t);
    return;
  }

  if (node.value) {
    const t = clipText(node.value, opts.clip);
    if (t) out.push(t);
  }

  renderChildren(node.children, out, opts);
}

function renderChildren(children, out, opts) {
  if (!children || children.length === 0) return;

  if (opts.cap && children.length > MAX_ITEMS) {
    const roleCounts = new Map();
    for (const ch of children) {
      roleCounts.set(ch.role, (roleCounts.get(ch.role) || 0) + 1);
    }
    const [topRole, topCount] = [...roleCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const isRepetitive = topCount > MAX_ITEMS && (
      LIST_ITEM_ROLES.has(topRole) ||
      topRole === 'generic' || topRole === 'group' || topRole === 'region'
    );

    if (isRepetitive) {
      let seen = 0;
      let skipped = 0;
      for (const ch of children) {
        if (ch.role === topRole) {
          seen++;
          if (seen > MAX_ITEMS) { skipped++; continue; }
        }
        renderNode(ch, out, opts);
      }
      if (skipped > 0) out.push(`…+${skipped}`);
      return;
    }
  }

  for (const ch of children) renderNode(ch, out, opts);
}

function grepLines(lines, query) {
  const qLower = query.toLowerCase();
  const hits = new Set();

  for (let i = 0; i < lines.length; i++) {
    if (lines[i].toLowerCase().includes(qLower)) hits.add(i);
  }
  if (hits.size === 0 && qLower.includes(' ')) {
    const terms = qLower.split(/\s+/).filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].toLowerCase();
      if (terms.every((t) => l.includes(t))) hits.add(i);
    }
  }
  if (hits.size === 0) return `(no match: ${query})`;

  const include = new Set();
  for (const idx of hits) {
    for (let j = Math.max(0, idx - 2); j <= Math.min(lines.length - 1, idx + 2); j++) {
      include.add(j);
    }
    if (lines[idx].startsWith('| ')) {
      let k = idx;
      while (k > 0 && lines[k - 1].startsWith('| ')) k--;
      include.add(k);
    }
  }
  const sorted = [...include].sort((a, b) => a - b);
  const out = [];
  let prev = -2;
  for (const idx of sorted) {
    if (prev !== -2 && idx > prev + 1) out.push('--');
    out.push(lines[idx]);
    prev = idx;
  }
  if (out.length > MAX_FIND_LINES) {
    return out.slice(0, MAX_FIND_LINES).join('\n') + `\n…+${out.length - MAX_FIND_LINES}`;
  }
  return out.join('\n');
}

function processSnapshot(session, rawOutput, renderOpts = {}) {
  const { url, title, yaml } = extractSnapshotAndMeta(rawOutput, process.cwd());
  if (!yaml) {
    const err = extractError(rawOutput);
    if (err) return `!ERR: ${err}`;
    return rawOutput.trim();
  }

  const tree = parseYamlTree(yaml);
  const scoped = collectScopedRoots(tree, Boolean(renderOpts.all));

  const roles = {};
  for (const r of scoped) registerRoles(r, roles);

  const fullLines = [];
  for (const r of scoped) renderNode(r, fullLines, { clip: false, cap: false, includeAll: Boolean(renderOpts.all) });

  const terseLines = [];
  for (const r of scoped) renderNode(r, terseLines, { clip: !renderOpts.full, cap: !renderOpts.full, includeAll: Boolean(renderOpts.all) });

  const dedup = (arr) => arr.filter((l, i) => l && (i === 0 || l !== arr[i - 1]));
  const cleanFull = dedup(fullLines);
  const cleanTerse = dedup(terseLines);

  saveState(session, { roles, lines: cleanFull, url, title });

  const header = url ? `@ ${url}${title ? ` | ${title}` : ''}` : '';
  if (renderOpts.find) {
    return [header, grepLines(cleanFull, renderOpts.find)].filter(Boolean).join('\n');
  }
  const hints = [];
  const captchaHint = detectCaptchaHint(yaml, cleanFull);
  if (captchaHint) hints.push(captchaHint);
  const vdomHint = detectVirtualDomHint(scoped, cleanTerse, url);
  if (vdomHint) hints.push(vdomHint);
  return [header, ...cleanTerse, ...hints].filter(Boolean).join('\n');
}

function detectCaptchaHint(rawYaml, cleanFull) {
  const hay = (rawYaml || '') + '\n' + (cleanFull || []).join('\n');
  if (/recaptcha|google\.com\/recaptcha|私はロボットではありません|i['’]m not a robot/i.test(hay)) {
    return '!HINT: CAPTCHA_DETECTED (reCAPTCHA) — skip or hand off to human.';
  }
  if (/hcaptcha/i.test(hay)) {
    return '!HINT: CAPTCHA_DETECTED (hCaptcha) — skip or hand off to human.';
  }
  if (/cf-turnstile|challenges\.cloudflare\.com|verify you are human/i.test(hay)) {
    return '!HINT: CAPTCHA_DETECTED (Cloudflare Turnstile) — skip or hand off to human.';
  }
  return null;
}

function detectVirtualDomHint(scoped, cleanTerse, url) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  let hasDialog = false;
  let articleCount = 0;
  let unexpandedFeed = null;

  function countDescendants(node) {
    let articles = 0;
    let items = 0;
    function walk(n) {
      for (const ch of n.children || []) {
        if (ch.role === 'article') articles++;
        if (ch.role === 'text' || ch.role === 'paragraph' || ch.role === 'button' || ch.role === 'link' || ch.role === 'heading') {
          if (ch.value || ch.name) items++;
        }
        walk(ch);
      }
    }
    walk(node);
    return { articles, items };
  }

  const FEED_NAME_RE = /(timeline|タイムライン|ホームタイムライン|for you|following|おすすめ|フォロー中|feed|フィード)/i;

  function scan(node) {
    if (!node) return;
    if (node.role === 'dialog' || node.role === 'alertdialog') hasDialog = true;
    if (node.role === 'article') {
      const txt = node.name || collectPlainText(node);
      if (txt && txt.length >= 15) articleCount++;
    }
    if (!unexpandedFeed) {
      const isFeedRole = node.role === 'feed';
      const isNamedFeedContainer = (node.role === 'generic' || node.role === 'region' || node.role === 'list') && FEED_NAME_RE.test(node.name || '');
      if (isFeedRole || isNamedFeedContainer) {
        const { articles, items } = countDescendants(node);
        if (articles === 0 && items <= 2) {
          unexpandedFeed = node.name || node.role;
        }
      }
    }
    for (const ch of node.children || []) scan(ch);
  }
  for (const r of scoped) scan(r);

  if (hasDialog) return null;
  if (unexpandedFeed && articleCount === 0) {
    return `!HINT: unexpanded timeline/feed container ("${unexpandedFeed}") in snap; use 'pwf eval -' to query DOM (e.g. article elements).`;
  }
  if (cleanTerse.length === 0) {
    return `!HINT: page rendered empty in snap (SPA still loading or virtualized). Try 'pwf do wait:2000' or 'pwf eval -' to inspect DOM.`;
  }
  if (articleCount === 0 && cleanTerse.length <= 8 && cleanTerse.some((l) => /^(loading|読み込み中|読込中)/i.test(l.trim()))) {
    return `!HINT: feed appears still loading or virtualized; try 'pwf do wait:2000' or 'pwf eval -' to extract DOM items.`;
  }
  return null;
}

const ECO_RESOURCE_TYPES = ['image', 'media', 'font'];
const ECO_BLOCKED_ORIGINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googletagmanager.com',
  'google-analytics.com',
  'adservice.google.com',
  'adservice.google.co.jp',
  'amazon-adsystem.com',
  'criteo.com',
  'taboola.com',
  'outbrain.com',
  'yads.c.yimg.jp',
  'pagead2.googlesyndication.com',
  'securepubads.g.doubleclick.net',
  'cdn.taboola.com',
  'gum.criteo.com',
];

function buildEcoEnv(opts, baseEnv = null) {
  if (!opts.eco) return baseEnv;
  const env = baseEnv ? { ...baseEnv } : {};
  const existing = (env.PLAYWRIGHT_MCP_BLOCKED_ORIGINS || process.env.PLAYWRIGHT_MCP_BLOCKED_ORIGINS || '')
    .split(';').map((x) => x.trim()).filter(Boolean);
  const merged = Array.from(new Set([...existing, ...ECO_BLOCKED_ORIGINS]));
  env.PLAYWRIGHT_MCP_BLOCKED_ORIGINS = merged.join(';');
  return env;
}

function enableEcoRoutes(session, { includeAdRoutes = false } = {}) {
  for (const rtype of ECO_RESOURCE_TYPES) {
    runPw(session, ['route', '**/*', '--resource-type', rtype, '--abort']);
  }
  if (includeAdRoutes) {
    for (const host of ECO_BLOCKED_ORIGINS) {
      runPw(session, ['route', `**/*${host}/**`, '--abort']);
    }
  }
}

function disableEcoRoutes(session) {
  return runPw(session, ['unroute']);
}

function buildExtensionEnv(opts) {
  if (!opts.extension) return null;
  const env = {};
  if (opts.foreground) {
    env.PLAYWRIGHT_MCP_BACKGROUND = '0';
  } else if (process.env.PLAYWRIGHT_MCP_BACKGROUND === undefined) {
    env.PLAYWRIGHT_MCP_BACKGROUND = '1';
  }
  const useTabGroup = Boolean(opts.tabGroup && !opts.noTabGroup);
  if (useTabGroup) {
    if (process.env.PLAYWRIGHT_MCP_SESSION_NAME === undefined) {
      env.PLAYWRIGHT_MCP_SESSION_NAME = opts.sessionName || `pwf · ${opts.session}`;
    }
    if (process.env.PLAYWRIGHT_MCP_RESUME_SESSION === undefined) {
      env.PLAYWRIGHT_MCP_RESUME_SESSION = '1';
    }
  } else if (process.env.PLAYWRIGHT_MCP_NO_TAB_GROUP === undefined) {
    env.PLAYWRIGHT_MCP_NO_TAB_GROUP = '1';
  }
  // Close session tabs via extension on disconnect (releaseAll() -> chrome.tabs.remove())
  // instead of calling tab-close while chrome.debugger is still attached (#6).
  if (opts.keepTabs && !opts.closeTabs) {
    env.PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT = '0';
  } else if (opts.closeTabs || process.env.PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT === undefined) {
    env.PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT = '1';
  }
  return buildEcoEnv(opts, env);
}

function buildAttachArgs(opts) {
  const args = ['attach'];
  if (opts.extension) {
    args.push(`--extension=${opts.extension}`);
    if (opts.profileDirName) args.push(`--profile-dir-name=${opts.profileDirName}`);
  } else if (opts.cdp) {
    args.push(`--cdp=${opts.cdp}`);
  } else {
    args.push('--extension=chrome');
  }
  if (opts.config) args.push(`--config=${opts.config}`);
  return args;
}

function buildOpenArgs(url, opts) {
  const args = ['open'];
  if (url) args.push(url);
  if (opts.browser || !opts.config) args.push(`--browser=${opts.browser || 'chrome'}`);
  if (opts.headed) args.push('--headed');
  if (opts.mobile) args.push('--mobile');
  if (opts.persistent) args.push('--persistent');
  if (opts.profile) args.push(`--profile=${opts.profile}`);
  if (opts.config) args.push(`--config=${opts.config}`);
  return args;
}

function ensureSnapshotAndPrint(session, res, renderOpts, afterPrint = null) {
  let combined = (res.stdout || '') + '\n' + (res.stderr || '');
  if (isDialogBlocked(combined)) {
    const acc = runPw(session, ['dialog-accept']);
    combined = (acc.stdout || '') + '\n' + (acc.stderr || '');
  }
  let out = processSnapshot(session, combined, renderOpts);
  if (!extractSnapshotAndMeta(combined, process.cwd()).yaml && res.status === 0) {
    let snapRes = runPw(session, ['snapshot']);
    let snapCombined = (snapRes.stdout || '') + '\n' + (snapRes.stderr || '');
    if (isDialogBlocked(snapCombined)) {
      runPw(session, ['dialog-accept']);
      snapRes = runPw(session, ['snapshot']);
      snapCombined = (snapRes.stdout || '') + '\n' + (snapRes.stderr || '');
    }
    out = processSnapshot(session, snapCombined, renderOpts);
  }
  console.log(out);
  if (typeof afterPrint === 'function') afterPrint();
  process.exit(res.status ?? 0);
}

function handleOpen(opts, rest) {
  const url = rest[0];
  if (!url && !opts.extension && !opts.cdp) {
    console.error('open requires <url>');
    process.exit(1);
  }

  // If --extension or --cdp is specified on open, attach first then optionally goto
  if (opts.extension || opts.cdp) {
    resolveExtensionAttachGuards(opts, url);
    const attRes = runPw(opts.session, buildAttachArgs(opts), buildExtensionEnv(opts));
    if (attRes.status !== 0) {
      const err = extractError((attRes.stdout || '') + '\n' + (attRes.stderr || ''));
      appendAuditLog({ session: opts.session, cmd: 'open-attach', url: url || null, status: attRes.status ?? 1 });
      console.error(`!ERR(attach): ${err || (attRes.stderr || attRes.stdout || '').trim()}`);
      if (/Daemon process exited with code 1/i.test(err || attRes.stderr || '')) {
        console.error('!HINT: A lingering beforeunload/alert dialog in Chrome may be blocking attach. Dismiss it in Chrome or run `pwf reset`.');
      }
      process.exit(attRes.status ?? 1);
    }
    const extEnv = buildExtensionEnv(opts);
    const closeOnDisconnect = Boolean(opts.extension && extEnv && extEnv.PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT === '1');
    if (opts.eco) enableEcoRoutes(opts.session);
    saveAttachMeta(opts.session, { extension: Boolean(opts.extension), closeTabsOnDisconnect: closeOnDisconnect, eco: Boolean(opts.eco), blockedOriginsActive: Boolean(opts.eco) });
    const cleanupAttached = opts.once ? () => {
      if (!closeOnDisconnect && !opts.keepTabs) closeSessionTabs(opts.session, { timeout: 5000, noExitOnTimeout: true });
      runPw(opts.session, ['detach'], null, { timeout: 5000, noExitOnTimeout: true });
      try { fs.rmSync(stateFile(opts.session), { force: true }); } catch {}
    } : null;
    if (url) {
      const goRes = runPwAutoDialog(opts.session, ['goto', url]);
      ensureSnapshotAndPrint(opts.session, goRes, opts, cleanupAttached);
      return;
    }
    ensureSnapshotAndPrint(opts.session, attRes, opts, cleanupAttached);
    return;
  }

  const openEnv = buildEcoEnv(opts);
  let res;
  if (opts.eco && url) {
    // Open about:blank first so resource abort routes are active before loading the target URL
    const initRes = runPw(opts.session, buildOpenArgs('about:blank', opts), openEnv);
    if (initRes.status !== 0) {
      appendAuditLog({ session: opts.session, cmd: 'open', url, once: Boolean(opts.once), eco: true, status: initRes.status ?? 1 });
      ensureSnapshotAndPrint(opts.session, initRes, opts);
      return;
    }
    enableEcoRoutes(opts.session);
    saveAttachMeta(opts.session, { extension: false, closeTabsOnDisconnect: false, eco: true, blockedOriginsActive: true });
    res = runPwAutoDialog(opts.session, ['goto', url]);
  } else {
    res = runPw(opts.session, buildOpenArgs(url, opts), openEnv);
    if (opts.eco && res.status === 0) {
      enableEcoRoutes(opts.session);
      saveAttachMeta(opts.session, { extension: false, closeTabsOnDisconnect: false, eco: true, blockedOriginsActive: true });
    }
  }
  appendAuditLog({ session: opts.session, cmd: 'open', url: url || null, once: Boolean(opts.once), eco: Boolean(opts.eco), status: res.status ?? 0 });
  const cleanupStandalone = opts.once ? () => {
    runPw(opts.session, ['close'], null, { timeout: 5000, noExitOnTimeout: true });
    try { fs.rmSync(stateFile(opts.session), { force: true }); } catch {}
  } : null;
  ensureSnapshotAndPrint(opts.session, res, opts, cleanupStandalone);
}

function handleAttach(opts, rest) {
  const url = rest[0];
  if (!opts.extension && !opts.cdp) opts.extension = 'chrome';
  resolveExtensionAttachGuards(opts, url);
  const attRes = runPw(opts.session, buildAttachArgs(opts), buildExtensionEnv(opts));
  if (attRes.status !== 0) {
    const err = extractError((attRes.stdout || '') + '\n' + (attRes.stderr || ''));
    appendAuditLog({ session: opts.session, cmd: 'attach', url: url || null, status: attRes.status ?? 1 });
    console.error(`!ERR(attach): ${err || (attRes.stderr || attRes.stdout || '').trim()}`);
    if (/Daemon process exited with code 1/i.test(err || attRes.stderr || '')) {
      console.error('!HINT: A lingering beforeunload/alert dialog in Chrome may be blocking attach. Dismiss it in Chrome or run `pwf reset`.');
    }
    process.exit(attRes.status ?? 1);
  }
  const extEnv = buildExtensionEnv(opts);
  const closeOnDisconnect = Boolean(opts.extension && extEnv && extEnv.PLAYWRIGHT_MCP_CLOSE_TABS_ON_DISCONNECT === '1');
  if (opts.eco) enableEcoRoutes(opts.session);
  saveAttachMeta(opts.session, { extension: Boolean(opts.extension), closeTabsOnDisconnect: closeOnDisconnect, eco: Boolean(opts.eco), blockedOriginsActive: Boolean(opts.eco) });
  appendAuditLog({ session: opts.session, cmd: 'attach', url: url || null, profile: opts.profileDirName || null, closeTabsOnDisconnect: closeOnDisconnect, eco: Boolean(opts.eco), status: 0 });
  if (url) {
    const goRes = runPwAutoDialog(opts.session, ['goto', url]);
    ensureSnapshotAndPrint(opts.session, goRes, opts);
    return;
  }
  ensureSnapshotAndPrint(opts.session, attRes, opts);
}

function isDialogBlocked(text) {
  return /blocked by an open|###\s+Modal state|run dialog-accept or dialog-dismiss/i.test(text || '');
}

const DIALOG_RETRYABLE = new Set(['goto', 'snapshot', 'tab-list', 'reload', 'go-back', 'screenshot']);
function runPwAutoDialog(session, args, extraEnv = null, pwOpts = null) {
  // Default timeout so a native beforeunload/alert dialog cannot hang forever:
  // without it ACTIVE_TIMEOUT_MS=0 meant the timeout branch below never fired
  // in normal use and Chrome sat on "Leave site?" until dismissed by hand.
  const baseOpts = { ...(pwOpts || {}) };
  if (!baseOpts.timeout && ACTIVE_TIMEOUT_MS <= 0) baseOpts.timeout = 30000;
  const optsNoExit = { ...baseOpts, noExitOnTimeout: true };
  let res = runPw(session, args, extraEnv, optsNoExit);
  const combined = (res.stdout || '') + '\n' + (res.stderr || '');
  if (res.timedOut) {
    // Try accepting a potentially blocking beforeunload/alert dialog once before failing
    const acc = runPw(session, ['dialog-accept'], null, { timeout: 5000, noExitOnTimeout: true });
    if (acc.status === 0 && !acc.timedOut) {
      // Only re-run idempotent commands; eval/click/press may have already
      // taken effect before the dialog appeared, so snapshot instead.
      if (DIALOG_RETRYABLE.has(args[0])) return runPw(session, args, extraEnv, baseOpts);
      const snap = runPw(session, ['snapshot'], null, { ...baseOpts, noExitOnTimeout: true });
      return snap.status === 0 ? snap : acc;
    }
    if (!pwOpts || !pwOpts.noExitOnTimeout) {
      console.error(`!TIMEOUT: command exceeded ${res.timeoutMs}ms (run 'pwf reset' if the session is stuck).`);
      process.exit(124);
    }
    return res;
  }
  if (isDialogBlocked(combined)) {
    const acc = runPw(session, ['dialog-accept'], null, { ...baseOpts, noExitOnTimeout: true });
    if (args[0] === 'goto' || !DIALOG_RETRYABLE.has(args[0])) {
      return acc.status === 0 ? acc : runPw(session, ['snapshot'], null, baseOpts);
    }
    res = runPw(session, args, extraEnv, baseOpts);
  }
  return res;
}

function handleGoto(opts, rest) {
  const url = rest[0];
  if (!url) {
    console.error('goto requires <url>');
    process.exit(1);
  }
  const res = runPwAutoDialog(opts.session, ['goto', url]);
  appendAuditLog({ session: opts.session, cmd: 'goto', url, status: res.status ?? 0 });
  ensureSnapshotAndPrint(opts.session, res, opts);
}

function handleSnap(opts) {
  const res = runPwAutoDialog(opts.session, ['snapshot']);
  ensureSnapshotAndPrint(opts.session, res, opts);
}

function parseDoSteps(args) {
  const steps = [];
  for (const arg of args) {
    if (/^goto:https?:\/\/.+$/i.test(arg)) {
      steps.push({ kind: 'goto', url: arg.slice(5) });
      continue;
    }
    if (/^wait:\d+$/i.test(arg)) {
      steps.push({ kind: 'wait', ms: parseInt(arg.slice(5), 10) });
      continue;
    }
    if (/^press:.+$/i.test(arg)) {
      steps.push({ kind: 'press', key: arg.slice(6) });
      continue;
    }
    const m = arg.match(/^((?:f\d+)?e\d+)(?:=(.*))?$/);
    if (m) {
      steps.push({ kind: 'ref', ref: m[1], val: m[2] !== undefined ? m[2] : null });
    } else if (steps.length > 0 && steps[steps.length - 1].kind === 'ref' && steps[steps.length - 1].val !== null) {
      steps[steps.length - 1].val += ' ' + arg;
    } else {
      steps.push({ kind: 'ref', ref: arg, val: null });
    }
  }
  return steps;
}

function sleepSync(ms) {
  const clamped = Math.max(0, Math.min(10000, ms || 0));
  if (clamped <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, clamped);
}

function handleDo(opts, rest) {
  if (rest.length === 0) {
    console.error('do requires <step>...');
    process.exit(1);
  }
  const state = loadState(opts.session);
  const steps = parseDoSteps(rest);
  let lastCombined = '';
  let lastRes = null;
  const auditActions = [];

  for (const step of steps) {
    if (step.kind === 'wait') {
      sleepSync(step.ms);
      auditActions.push({ kind: 'wait', ms: step.ms });
      continue;
    }
    let pwArgs;
    if (step.kind === 'goto') {
      pwArgs = ['goto', step.url];
      auditActions.push({ kind: 'goto', url: step.url });
    } else if (step.kind === 'press') {
      pwArgs = ['press', step.key];
      auditActions.push({ kind: 'press', key: step.key });
    } else {
      const role = state.roles[step.ref] || '';
      if (step.val !== null) {
        if (SELECT_ROLES.has(role)) {
          pwArgs = ['select', step.ref, step.val];
          auditActions.push({ kind: 'select', ref: step.ref, role, hasValue: true });
        } else if (CHECK_ROLES.has(role)) {
          const off = /^(false|0|no|off|uncheck)$/i.test(step.val.trim());
          pwArgs = [off ? 'uncheck' : 'check', step.ref];
          auditActions.push({ kind: off ? 'uncheck' : 'check', ref: step.ref, role });
        } else {
          pwArgs = ['fill', step.ref, step.val];
          auditActions.push({ kind: 'fill', ref: step.ref, role, hasValue: true });
        }
      } else {
        const act = CHECK_ROLES.has(role) ? 'check' : 'click';
        pwArgs = [act, step.ref];
        auditActions.push({ kind: act, ref: step.ref, role });
      }
    }

    lastRes = runPwAutoDialog(opts.session, pwArgs);
    lastCombined = (lastRes.stdout || '') + '\n' + (lastRes.stderr || '');

    if (extractSnapshotAndMeta(lastCombined, process.cwd()).yaml) {
      const updated = processSnapshot(opts.session, lastCombined, opts);
      Object.assign(state, loadState(opts.session));
      if (lastRes.status !== 0) {
        const err = extractError(lastCombined);
        appendAuditLog({ session: opts.session, cmd: 'do', url: state.url || null, actions: auditActions, status: lastRes.status ?? 1 });
        console.log(`!ERR(${step.ref || step.key || step.url}): ${err || 'command failed'}\n${updated}`);
        process.exit(lastRes.status ?? 1);
      }
    } else if (lastRes.status !== 0) {
      const err = extractError(lastCombined);
      appendAuditLog({ session: opts.session, cmd: 'do', url: state.url || null, actions: auditActions, status: lastRes.status ?? 1 });
      console.log(`!ERR(${step.ref || step.key || step.url}): ${err || 'command failed'}`);
      process.exit(lastRes.status ?? 1);
    }
  }
  appendAuditLog({ session: opts.session, cmd: 'do', url: state.url || null, actions: auditActions, status: 0 });

  if (extractSnapshotAndMeta(lastCombined, process.cwd()).yaml) {
    console.log(processSnapshot(opts.session, lastCombined, opts));
  } else {
    const snapRes = runPw(opts.session, ['snapshot']);
    console.log(processSnapshot(opts.session, (snapRes.stdout || '') + '\n' + (snapRes.stderr || ''), opts));
  }
  process.exit(0);
}

function handleFind(opts, rest) {
  const query = rest.join(' ').trim();
  if (!query) {
    console.error('find requires <query>');
    process.exit(1);
  }
  let state = loadState(opts.session);
  if (!state.lines || state.lines.length === 0) {
    const snapRes = runPw(opts.session, ['snapshot']);
    processSnapshot(opts.session, (snapRes.stdout || '') + '\n' + (snapRes.stderr || ''), opts);
    state = loadState(opts.session);
  }
  console.log(grepLines(state.lines || [], query));
  process.exit(0);
}

function handleShot(opts, rest) {
  let targetPath = '';
  let ref = '';
  for (const a of rest) {
    if (/^(?:f\d+)?e\d+$/.test(a)) ref = a;
    else if (!targetPath) targetPath = a;
  }
  const safeSess = String(opts.session || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const absPath = targetPath
    ? path.resolve(process.cwd(), targetPath)
    : path.join(os.tmpdir(), `pwf-shot-${safeSess}-${Date.now()}.png`);

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  const pwArgs = ['screenshot'];
  if (ref) pwArgs.push(ref);
  pwArgs.push(`--filename=${absPath}`);
  if (opts.fullPage) pwArgs.push('--full-page');

  const res = runPwAutoDialog(opts.session, pwArgs);
  const combined = (res.stdout || '') + '\n' + (res.stderr || '');
  if (res.status !== 0) {
    const err = extractError(combined);
    console.error(`!ERR(shot): ${err || combined.trim()}`);
    process.exit(res.status ?? 1);
  }
  if (fs.existsSync(absPath)) {
    console.log(`SCREENSHOT: ${absPath}`);
  } else {
    // Fallback: parse saved path from playwright-cli output
    const m = combined.match(/\(([^)]+\.(?:png|jpe?g|webp))\)/i);
    const found = m ? path.resolve(process.cwd(), m[1]) : absPath;
    console.log(`SCREENSHOT: ${found}`);
  }
  process.exit(0);
}

function handleEval(opts, rest) {
  let expr = '';
  if (opts.evalFile) {
    try {
      expr = fs.readFileSync(path.resolve(process.cwd(), opts.evalFile), 'utf8').trim();
    } catch (e) {
      console.error(`!ERR(eval): cannot read file ${opts.evalFile}: ${e.message}`);
      process.exit(1);
    }
  } else if (rest.length === 1 && rest[0] === '-') {
    expr = fs.readFileSync(0, 'utf8').trim();
  } else {
    expr = rest.join(' ').trim();
  }
  if (!expr) {
    console.error('eval requires <js>, `-` (stdin), or `--file=<path>`');
    process.exit(1);
  }
  const res = runPwAutoDialog(opts.session, ['eval', expr]);
  const combined = (res.stdout || '') + '\n' + (res.stderr || '');
  appendAuditLog({ session: opts.session, cmd: 'eval', url: loadState(opts.session).url || null, bytes: expr.length, status: res.status ?? 0 });
  if (res.status !== 0) {
    console.error(`!ERR(eval): ${extractError(combined) || combined.trim()}`);
    process.exit(res.status ?? 1);
  }
  const m = combined.match(/###\s+Result\s*\n([\s\S]*?)(?=\n###\s+|\s*$)/i);
  console.log(m ? m[1].trim() : combined.trim());
  process.exit(0);
}

function handleTabs(opts, cmd, rest) {
  let pwArgs;
  if (cmd === 'tabs' || rest.length === 0) {
    pwArgs = ['tab-list'];
  } else if (rest[0] === 'new') {
    pwArgs = rest[1] ? ['tab-new', rest[1]] : ['tab-new'];
  } else if (rest[0] === 'close') {
    pwArgs = rest[1] ? ['tab-close', rest[1]] : ['tab-close'];
  } else {
    pwArgs = ['tab-select', rest[0]];
  }
  const res = runPwAutoDialog(opts.session, pwArgs);
  const combined = (res.stdout || '') + '\n' + (res.stderr || '');
  if (pwArgs[0] === 'tab-list') {
    const m = combined.match(/###\s+(?:Open tabs|Result)\s*\n([\s\S]*?)(?=\n###\s+|\s*$)/i);
    console.log(m ? m[1].trim() : combined.trim());
  } else {
    ensureSnapshotAndPrint(opts.session, res, opts);
    return;
  }
  process.exit(res.status ?? 0);
}

function closeSessionTabs(session, pwOpts = null) {
  // Accept any lingering beforeunload/alert dialog before listing/closing tabs
  let listRes = runPwAutoDialog(session, ['tab-list'], null, pwOpts);
  if (listRes.status !== 0 || listRes.timedOut) return 0;
  const combined = (listRes.stdout || '') + '\n' + (listRes.stderr || '');
  const indices = [];
  for (const line of combined.split(/\r?\n/)) {
    const m = line.match(/^\s*-\s*(\d+):/);
    if (m) indices.push(parseInt(m[1], 10));
  }
  if (indices.length === 0) return 0;
  indices.sort((a, b) => b - a);
  let closed = 0;
  for (const idx of indices.slice(0, 30)) {
    const cr = runPwAutoDialog(session, ['tab-close', String(idx)], null, pwOpts);
    if (cr.status === 0) closed++;
  }
  return closed;
}

function handleEco(opts, rest) {
  const action = (rest[0] || 'status').toLowerCase();
  const state = loadState(opts.session);
  const prevMeta = (state && state.attachMeta) ? state.attachMeta : {};

  if (action === 'on' || action === 'enable') {
    const includeAdRoutes = !prevMeta.blockedOriginsActive;
    enableEcoRoutes(opts.session, { includeAdRoutes });
    saveAttachMeta(opts.session, { ...prevMeta, eco: true });
    appendAuditLog({ session: opts.session, cmd: 'eco', action: 'on', eco: true, status: 0 });
    console.log('eco: on (blocking image, media, font + ad/tracker domains)');
    process.exit(0);
  }
  if (action === 'off' || action === 'disable') {
    const res = disableEcoRoutes(opts.session);
    saveAttachMeta(opts.session, { ...prevMeta, eco: false });
    appendAuditLog({ session: opts.session, cmd: 'eco', action: 'off', eco: false, status: res.status ?? 0 });
    if (prevMeta.blockedOriginsActive) {
      console.log('eco: off (resource routes cleared; note: launch-time ad origin blocklist stays active until close/detach)');
    } else {
      console.log('eco: off (routes cleared)');
    }
    process.exit(res.status ?? 0);
  }
  if (action === 'status') {
    const rl = runPw(opts.session, ['route-list'], null, { timeout: 5000, noExitOnTimeout: true });
    const text = ((rl.stdout || '') + '\n' + (rl.stderr || '')).trim();
    const activeRoutes = (text.match(/^\s*\d+\./gm) || []).length;
    const isOn = Boolean(prevMeta.eco || activeRoutes > 0);
    console.log(`eco: ${isOn ? 'on' : 'off'} (active routes: ${activeRoutes}${prevMeta.blockedOriginsActive ? ', blockedOrigins: on' : ''})`);
    process.exit(0);
  }
  console.error('Usage: pwf [-s=<session>] eco [on|off|status]');
  process.exit(1);
}

function handleCloseOrDetach(opts, cmd) {
  let closedTabs = 0;
  const state = loadState(opts.session);
  const closeOnDisconnect = Boolean(state && state.attachMeta && state.attachMeta.closeTabsOnDisconnect);
  const shouldKeepTabs = Boolean(opts.keepTabs && !opts.closeTabs);
  // Only call tab-close before detach for legacy/CDP/keep-tabs sessions where extension won't close tabs on disconnect.
  // For extension sessions with closeTabsOnDisconnect=1 (default since v1.5.2), let Playwright Extension
  // detach chrome.debugger (releaseAll) BEFORE calling chrome.tabs.remove() so Chrome never leaks an orphaned Browser (#6).
  if (cmd === 'detach' && !shouldKeepTabs && !closeOnDisconnect) {
    closedTabs = closeSessionTabs(opts.session);
  }
  const res = runPwAutoDialog(opts.session, [cmd]);
  try { fs.rmSync(stateFile(opts.session), { force: true }); } catch {}
  appendAuditLog({ session: opts.session, cmd, closedTabs, closeTabsOnDisconnect: closeOnDisconnect, keptTabs: shouldKeepTabs, status: res.status ?? 0 });
  if (res.status === 0) {
    if (cmd === 'detach') {
      if (shouldKeepTabs && closeOnDisconnect) {
        console.log('detached (note: session was attached with close-tabs-on-disconnect; pass --keep-tabs to `pwf attach` to keep tabs open)');
      } else if (shouldKeepTabs) {
        console.log('detached (tabs kept)');
      } else if (closeOnDisconnect) {
        console.log('detached (session tabs closed on disconnect)');
      } else if (closedTabs > 0) {
        console.log(`detached (closed ${closedTabs} tab${closedTabs === 1 ? '' : 's'})`);
      } else {
        console.log('detached');
      }
    } else {
      console.log('closed');
    }
  } else {
    console.error(extractError((res.stdout || '') + '\n' + (res.stderr || '')) || `${cmd} failed`);
  }
  process.exit(res.status ?? 0);
}

function handleReset(opts) {
  // Best-effort recovery with short per-step timeout (never aborts early on timeout).
  // Detach before falling back to close so extension releases chrome.debugger before removing tabs (#6).
  const stepOpts = { timeout: opts.timeoutMs > 0 ? opts.timeoutMs : 5000, noExitOnTimeout: true };
  const state = loadState(opts.session);
  const closeOnDisconnect = Boolean(state && state.attachMeta && state.attachMeta.closeTabsOnDisconnect);
  runPw(opts.session, ['dialog-accept'], null, stepOpts);
  let closedTabs = 0;
  if (!closeOnDisconnect) {
    closedTabs = closeSessionTabs(opts.session, stepOpts);
  }
  const dRes = runPw(opts.session, ['detach'], null, stepOpts);
  if (dRes.status !== 0 || dRes.timedOut) {
    runPw(opts.session, ['close'], null, stepOpts);
  }
  try { fs.rmSync(stateFile(opts.session), { force: true }); } catch {}
  appendAuditLog({ session: opts.session, cmd: 'reset', closedTabs, closeTabsOnDisconnect: closeOnDisconnect, status: 0 });
  console.log(`reset: session "${opts.session}" cleared${closedTabs > 0 ? ` (closed ${closedTabs} tab${closedTabs === 1 ? '' : 's'})` : ''}`);
  process.exit(0);
}

function main() {
  const { opts, pos } = parseArgs(process.argv.slice(2));
  const [cmd, ...rest] = pos;

  if (opts.version || cmd === 'version') {
    console.log(`pwf ${PWF_VERSION}`);
    process.exit(0);
  }

  if (opts.help || !cmd || cmd === 'help') {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  if (opts.timeoutMs > 0) ACTIVE_TIMEOUT_MS = opts.timeoutMs;
  if (cmd !== 'profile') applyPreset(opts);

  switch (cmd) {
    case 'doctor': handleDoctor(); break;
    case 'guide':
    case 'skill': handleGuide(); break;
    case 'log': handleLog(rest); break;
    case 'reset': handleReset(opts); break;
    case 'install-browser': {
      const chromePath = detectSystemChrome();
      if (chromePath) {
        console.error(`!INSTALL_BLOCKED: System Chrome already exists at ${chromePath}.`);
        console.error('Do NOT download browsers (~1.3 GB). Use `pwf open <url>` or `pwf attach <url>` directly.');
        process.exit(2);
      }
      console.error('!INSTALL_HINT: System Chrome not found. Install ONLY Chromium (not the full 1.3 GB bundle):');
      console.error('  npx playwright-cli install-browser chromium');
      process.exit(2);
    }
    case 'auth': handleAuth(rest); break;
    case 'profile': handleProfile(opts, rest); break;
    case 'open': handleOpen(opts, rest); break;
    case 'attach': handleAttach(opts, rest); break;
    case 'goto': handleGoto(opts, rest); break;
    case 'do':
    case 'run':
    case 'act': handleDo(opts, rest); break;
    case 'find':
    case 'grep': handleFind(opts, rest); break;
    case 'snap':
    case 'snapshot': handleSnap(opts); break;
    case 'shot':
    case 'screenshot': handleShot(opts, rest); break;
    case 'eval': handleEval(opts, rest); break;
    case 'press': {
      const res = runPwAutoDialog(opts.session, ['press', ...rest]);
      ensureSnapshotAndPrint(opts.session, res, opts);
      break;
    }
    case 'back': {
      const res = runPwAutoDialog(opts.session, ['go-back']);
      ensureSnapshotAndPrint(opts.session, res, opts);
      break;
    }
    case 'reload': {
      const res = runPwAutoDialog(opts.session, ['reload']);
      ensureSnapshotAndPrint(opts.session, res, opts);
      break;
    }
    case 'tabs':
    case 'tab': handleTabs(opts, cmd, rest); break;
    case 'dialog': {
      const sub = rest[0] === 'dismiss' ? 'dialog-dismiss' : 'dialog-accept';
      const pwArgs = rest[1] ? [sub, rest.slice(1).join(' ')] : [sub];
      const res = runPw(opts.session, pwArgs);
      ensureSnapshotAndPrint(opts.session, res, opts);
      break;
    }
    case 'list': {
      const res = runPw(null, ['list', '--all']);
      console.log(((res.stdout || '') + '\n' + (res.stderr || '')).trim());
      process.exit(res.status ?? 0);
      break;
    }
    case 'eco':
    case 'lite': handleEco(opts, rest); break;
    case 'detach': handleCloseOrDetach(opts, 'detach'); break;
    case 'close': handleCloseOrDetach(opts, 'close'); break;
    default:
      console.error(`Unknown command: ${cmd}\nRun "pwf --help" for usage.`);
      process.exit(1);
  }
}

main();
