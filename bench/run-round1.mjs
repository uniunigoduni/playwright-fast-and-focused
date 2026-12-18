#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const VARIANTS = process.argv.slice(2).length
  ? process.argv.slice(2)
  : [
      'v0_raw',
      'v1_main_only',
      'v2_interactive_only',
      'v3_main_compact',
      'v4_delta_diff',
      'v5_compound_batch',
      'v6_readability_dual',
      'v7_search_first',
      'v8_dom_eval',
      'v9_smart_act',
      'v10_focus_state'
    ];

const CONCURRENCY = Number(process.env.CONCURRENCY || 4);
const RUNNER = process.env.BENCH_RUNNER || 'codex';

function runVariant(v) {
  return new Promise((resolve) => {
    const start = Date.now();
    const outPath = path.join(REPO_ROOT, 'bench', 'results', `${RUNNER}_${v}.json`);
    const child = spawn(process.execPath, [
      path.join(REPO_ROOT, 'bench', 'run-bench.mjs'),
      '--name', v,
      '--runner', RUNNER,
      '--tasks', process.env.BENCH_TASKS || 'T1_shop,T2_apply,T3_dashboard,T4_article',
      '--instructions-file', path.join(REPO_ROOT, 'variants', v, 'prompt.txt'),
      '--out', outPath
    ], {
      cwd: REPO_ROOT,
      env: { ...process.env, BENCH_TIMEOUT_MS: process.env.BENCH_TIMEOUT_MS || '90000' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stderr.on('data', d => process.stderr.write(d));
    child.on('close', () => {
      let data = null;
      try { data = JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch {}
      console.log(`DONE ${v} in ${Math.round((Date.now()-start)/1000)}s: pass=${data?.passCount}/${data?.totalTasks} calls=${data?.avgToolCalls} outCh=${data?.totalToolOutputChars} maxOutCh=${data?.maxToolOutputChars} uncachedIn=${data?.totalUncachedInputTokens} outTok=${data?.totalOutputTokens}`);
      resolve(data);
    });
  });
}

async function main() {
  const queue = [...VARIANTS];
  const results = [];
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    while (queue.length) {
      const v = queue.shift();
      const r = await runVariant(v);
      if (r) results.push(r);
    }
  });
  await Promise.all(workers);
  results.sort((a, b) =>
    (b.passRate - a.passRate) ||
    (a.totalToolOutputChars - b.totalToolOutputChars) ||
    (a.avgToolCalls - b.avgToolCalls)
  );
  const outName = process.env.SUMMARY_NAME || `${RUNNER}_round1_summary.json`;
  fs.writeFileSync(path.join(REPO_ROOT, 'bench', 'results', outName), JSON.stringify(results, null, 2));
  console.log('\n=== ROUND 1 LEADERBOARD ===');
  console.log('variant'.padEnd(22), 'pass'.padEnd(6), 'calls'.padStart(6), 'outCh'.padStart(8), 'maxOutCh'.padStart(9), 'uncIn'.padStart(8), 'outTok'.padStart(7), 'dur_s'.padStart(6));
  for (const r of results) {
    console.log(
      r.variant.padEnd(22),
      `${r.passCount}/${r.totalTasks}`.padEnd(6),
      String(r.avgToolCalls).padStart(6),
      String(r.totalToolOutputChars).padStart(8),
      String(r.maxToolOutputChars).padStart(9),
      String(r.totalUncachedInputTokens).padStart(8),
      String(r.totalOutputTokens).padStart(7),
      String(Math.round(r.totalDurationMs/1000)).padStart(6)
    );
  }
}
main();
