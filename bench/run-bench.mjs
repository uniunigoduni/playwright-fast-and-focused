#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const BASE_URL = process.env.BENCH_URL || 'http://127.0.0.1:18765';
const RUNNER = process.env.BENCH_RUNNER || 'codex'; // 'codex' or 'pi'
const MODEL = process.env.BENCH_MODEL || 'default';
const TIMEOUT_MS = Number(process.env.BENCH_TIMEOUT_MS || 120000);

export const TASKS = [
  {
    id: 'T1_shop',
    prompt: `Open ${BASE_URL}/shop, filter by Category "Audio", Max Price 15000, Sort by "Rating: High to Low", click Apply Filters, open the top matching product's details page, and reply with its exact SKU and Stock count.`,
    check: (text) => text.includes('AUD-4429') && /\b7\b/.test(text),
    expected: 'SKU=AUD-4429, Stock=7'
  },
  {
    id: 'T2_apply',
    prompt: `Open ${BASE_URL}/apply, fill Full Name "Taro Yamada", select Role "Engineer", select Plan "Pro", check "Agree to terms", submit the application, confirm in the confirmation modal, and reply with the exact CONFIRMATION_CODE.`,
    check: (text) => text.includes('CONF-PRO-8831-OK'),
    expected: 'CONF-PRO-8831-OK'
  },
  {
    id: 'T3_dashboard',
    prompt: `Open ${BASE_URL}/dashboard, find the ticket for "Project Orion" with Status "Urgent", click Inspect on that ticket, and reply with the exact APPROVAL_TOKEN.`,
    check: (text) => text.includes('ORION-7742-DELTA'),
    expected: 'ORION-7742-DELTA'
  },
  {
    id: 'T4_article',
    prompt: `Open ${BASE_URL}/article and extract the exact Latency (p99) value for "Mode-C" from the Latency Benchmarks table. Reply with that exact value.`,
    check: (text) => text.includes('13.4'),
    expected: '13.4 ms'
  }
];

function parseArgs(argv) {
  const opts = { name: 'unnamed', instructions: '', instructionsFile: '', tasks: TASKS.map(t => t.id), out: '', runner: RUNNER };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--name') opts.name = argv[++i];
    else if (a === '--instructions') opts.instructions = argv[++i];
    else if (a === '--instructions-file') opts.instructionsFile = argv[++i];
    else if (a === '--tasks') opts.tasks = argv[++i].split(',').filter(Boolean);
    else if (a === '--out') opts.out = argv[++i];
    else if (a === '--runner') opts.runner = argv[++i];
  }
  if (opts.instructionsFile) {
    opts.instructions = fs.readFileSync(opts.instructionsFile, 'utf8');
  }
  return opts;
}

async function runSingleTask(task, variantName, instructions, runner) {
  const session = `b_${variantName.replace(/[^a-zA-Z0-9]/g, '')}_${task.id}_${Date.now().toString(36).slice(-4)}`;
  const fullPrompt = [
    instructions.replaceAll('{{SESSION}}', session),
    '',
    `Browser session name to use: ${session}`,
    'IMPORTANT: Use ONLY the browser CLI command documented above via bash. Do NOT inspect local source files, curl/fetch the localhost URL directly, or bypass the browser.',
    `Task: ${task.prompt}`,
    'When done, output the final answer concisely and stop.'
  ].join('\n');

  const start = Date.now();
  return new Promise((resolve) => {
    const env = { ...process.env, PATH: `${path.join(REPO_ROOT, 'node_modules', '.bin')}:${process.env.HOME}/.local/bin:${process.env.PATH}` };
    let bin, args;
    if (runner === 'codex') {
      bin = process.env.BENCH_CODEX_BIN || 'codex';
      args = [
        'exec', '--json', '--skip-git-repo-check', '--dangerously-bypass-approvals-and-sandbox',
        '-c', 'model_reasoning_effort="low"',
        fullPrompt
      ];
    } else {
      bin = process.env.BENCH_PI_BIN || 'pi';
      args = [
        '--model', MODEL, '--thinking', 'off', '--no-session', '--no-mcp',
        '--no-skills', '--no-extensions', '--no-context-files', '--tools', 'bash',
        '--mode', 'json', '-p', fullPrompt
      ];
    }

    const child = spawn(bin, args, {
      cwd: REPO_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000);
    }, TIMEOUT_MS);

    child.stdout.on('data', d => { stdout += d.toString(); });
    child.stderr.on('data', d => { stderr += d.toString(); });

    child.on('close', (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - start;

      spawnSync(path.join(REPO_ROOT, 'node_modules', '.bin', 'playwright-cli'), [`-s=${session}`, 'close'], {
        cwd: REPO_ROOT,
        timeout: 10000
      });

      let turns = 0;
      let toolCalls = 0;
      let inputTokens = 0;
      let cachedInputTokens = 0;
      let outputTokens = 0;
      let totalTokens = 0;
      let maxTurnInputTokens = 0;
      let toolOutputChars = 0;
      let maxToolOutputChars = 0;
      let finalText = '';
      let commands = [];

      for (const line of stdout.split('\n')) {
        if (!line.trim().startsWith('{')) continue;
        try {
          const ev = JSON.parse(line);
          if (runner === 'codex') {
            if (ev.type === 'item.completed' && ev.item) {
              if (ev.item.type === 'command_execution') {
                toolCalls++;
                const outLen = (ev.item.aggregated_output || '').length;
                toolOutputChars += outLen;
                if (outLen > maxToolOutputChars) maxToolOutputChars = outLen;
                commands.push((ev.item.command || '').slice(0, 140));
              } else if (ev.item.type === 'agent_message' && ev.item.text) {
                finalText = ev.item.text.trim();
              }
            } else if (ev.type === 'turn.completed' && ev.usage) {
              turns++;
              const inp = ev.usage.input_tokens || 0;
              const cached = ev.usage.cached_input_tokens || 0;
              const out = ev.usage.output_tokens || 0;
              inputTokens += inp;
              cachedInputTokens += cached;
              outputTokens += out;
              totalTokens += (inp + out);
              if (inp > maxTurnInputTokens) maxTurnInputTokens = inp;
            }
          } else {
            if (ev.type === 'turn_end' && ev.message) {
              turns++;
              const u = ev.message.usage || {};
              const inp = (u.input || 0) + (u.cacheRead || 0);
              const out = u.output || 0;
              const tot = u.totalTokens || (inp + out);
              inputTokens += inp;
              cachedInputTokens += (u.cacheRead || 0);
              outputTokens += out;
              totalTokens += tot;
              if (inp > maxTurnInputTokens) maxTurnInputTokens = inp;
              if (Array.isArray(ev.toolResults)) {
                toolCalls += ev.toolResults.length;
                for (const tr of ev.toolResults) {
                  const len = JSON.stringify(tr.content || '').length;
                  toolOutputChars += len;
                  if (len > maxToolOutputChars) maxToolOutputChars = len;
                }
              }
              if (Array.isArray(ev.message.content)) {
                const texts = ev.message.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
                if (texts.trim()) finalText = texts.trim();
              }
            }
          }
        } catch {}
      }

      const uncachedInputTokens = Math.max(0, inputTokens - cachedInputTokens);
      const passed = !timedOut && task.check(finalText);
      resolve({
        taskId: task.id,
        passed,
        timedOut,
        exitCode: code,
        turns,
        toolCalls,
        inputTokens,
        cachedInputTokens,
        uncachedInputTokens,
        outputTokens,
        totalTokens,
        maxTurnInputTokens,
        toolOutputChars,
        maxToolOutputChars,
        durationMs,
        commands,
        finalText: finalText.slice(0, 400),
        stderr: stderr.slice(0, 300)
      });
    });
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const selected = TASKS.filter(t => opts.tasks.includes(t.id));
  const results = [];
  for (const task of selected) {
    const r = await runSingleTask(task, opts.name, opts.instructions, opts.runner);
    results.push(r);
    console.error(`[${opts.name}] ${task.id}: pass=${r.passed} calls=${r.toolCalls} outCh=${r.toolOutputChars} maxOutCh=${r.maxToolOutputChars} uncachedIn=${r.uncachedInputTokens} outTok=${r.outputTokens} ms=${r.durationMs}`);
  }
  const summary = {
    variant: opts.name,
    runner: opts.runner,
    model: opts.runner === 'codex' ? 'codex-default-low' : MODEL,
    timestamp: new Date().toISOString(),
    passCount: results.filter(r => r.passed).length,
    totalTasks: results.length,
    passRate: results.length ? Number((results.filter(r => r.passed).length / results.length).toFixed(3)) : 0,
    totalToolOutputChars: results.reduce((s, r) => s + r.toolOutputChars, 0),
    maxToolOutputChars: Math.max(0, ...results.map(r => r.maxToolOutputChars)),
    totalUncachedInputTokens: results.reduce((s, r) => s + r.uncachedInputTokens, 0),
    totalOutputTokens: results.reduce((s, r) => s + r.outputTokens, 0),
    totalTokens: results.reduce((s, r) => s + r.totalTokens, 0),
    avgToolCalls: results.length ? Number((results.reduce((s, r) => s + r.toolCalls, 0) / results.length).toFixed(2)) : 0,
    totalDurationMs: results.reduce((s, r) => s + r.durationMs, 0),
    results
  };
  const outPath = opts.out || path.join(REPO_ROOT, 'bench', 'results', `${opts.name}.json`);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

main();
