import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';

/** What `tolva-ci` may cost a CI job: the bundle's bytes and the median start of `--version`. */
export const budget = { bytes: 1_600_000, startMs: 800 };

const bundle = new URL('./dist/tolva-ci.js', import.meta.url);

function startMs(): number {
  const started = performance.now();
  execFileSync(process.execPath, [bundle.pathname, '--version']);
  return performance.now() - started;
}

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

const bytes = statSync(bundle).size;
const start = median(Array.from({ length: 5 }, startMs));
console.log(
  `tolva-ci: ${bytes} bytes (budget ${budget.bytes}), starts in ${start.toFixed(0)} ms (budget ${budget.startMs})`,
);
if (bytes > budget.bytes || start > budget.startMs) process.exitCode = 1;
