import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CiLogStep } from '@tolva/core';
import type { FailedLog } from './ci-logs.ts';

/** A failing check as an agent is told about it: where its job's log is, if tolva could read it. */
export interface FailingCheck {
  name: string;
  provider?: string;
  job?: string;
  url?: string;
  steps?: CiLogStep[];
  /** The log file, absolute. */
  file?: string;
}

export interface LogFiles {
  checks: FailingCheck[];
  /** The index of the log files, absolute; absent when no log was read. */
  index?: string;
}

/**
 * Writes one file per failing job, `<check>.<job>.log`, and an `index.json` listing each check's
 * CI, job, failing steps with their line ranges, and file, for the head. A check without a log is
 * listed by name only.
 */
export async function writeLogFiles(
  dir: string,
  head: string,
  checks: readonly string[],
  logs: readonly FailedLog[],
): Promise<LogFiles> {
  const listed = checks.map((name) => logged(dir, name, logs));
  if (logs.length === 0) return { checks: listed };
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await Promise.all(logs.map((log) => writeFile(fileOf(dir, log), log.text, { mode: 0o600 })));
  const index = join(dir, 'index.json');
  await writeFile(index, `${JSON.stringify({ head, checks: listed }, null, 2)}\n`);
  return { checks: listed, index };
}

function logged(dir: string, name: string, logs: readonly FailedLog[]): FailingCheck {
  const log = logs.find((each) => each.check === name);
  if (!log) return { name };
  const { provider, job, url, steps } = log;
  return { name, provider, job, ...(url && { url }), steps, file: fileOf(dir, log) };
}

function fileOf(dir: string, log: FailedLog): string {
  return join(dir, `${safe(log.check)}.${safe(log.job)}.log`);
}

function safe(part: string): string {
  return (
    part
      .replace(/[^\w.-]+/g, '-')
      .replace(/^[.-]+/, '')
      .slice(0, 80) || 'job'
  );
}
