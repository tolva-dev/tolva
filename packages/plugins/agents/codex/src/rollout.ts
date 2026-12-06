import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Billing } from '@tolva/agents';
import { billingOf, type TokenCount } from './rate-limits.ts';

/** Where Codex keeps its sessions: `$CODEX_HOME`, else `~/.codex`; unknown without either. */
export function codexHome(env: Record<string, string | undefined>): string | undefined {
  if (env.CODEX_HOME) return env.CODEX_HOME;
  return env.HOME ? join(env.HOME, '.codex') : undefined;
}

/**
 * The billing of a finished `codex exec` thread, from the last `token_count` its session rollout
 * (`sessions/YYYY/MM/DD/rollout-…-<thread>.jsonl`) recorded: `exec --json` leaves the rate limits out.
 */
export async function rolloutBilling(
  home: string | undefined,
  thread: string,
  now = new Date(),
): Promise<Billing | undefined> {
  if (!home) return undefined;
  const file = await rolloutFile(home, thread, now);
  if (!file) return undefined;
  const lines = (await readFile(file, 'utf8')).split('\n');
  const counts = lines.flatMap(tokenCountOf);
  return counts.length > 0 ? billingOf(counts.at(-1) ?? {}, now) : undefined;
}

/** The rollout is filed under the local day its thread started: today, or yesterday for a long call. */
async function rolloutFile(home: string, thread: string, now: Date) {
  const days = [now, new Date(now.getTime() - 86_400_000)].map((day) => dayDir(home, day));
  const found = await Promise.all(days.map((dir) => matching(dir, thread)));
  return found.find((file) => file !== undefined);
}

function dayDir(home: string, day: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const parts = [String(day.getFullYear()), pad(day.getMonth() + 1), pad(day.getDate())];
  return join(home, 'sessions', ...parts);
}

async function matching(dir: string, thread: string): Promise<string | undefined> {
  const names = await readdir(dir).catch(() => [] as string[]);
  const name = names.find(
    (each) => each.startsWith('rollout-') && each.endsWith(`-${thread}.jsonl`),
  );
  return name && join(dir, name);
}

function tokenCountOf(line: string): TokenCount[] {
  try {
    const event = JSON.parse(line) as { type?: string; payload?: TokenCount & { type?: string } };
    return event.type === 'event_msg' && event.payload?.type === 'token_count'
      ? [event.payload]
      : [];
  } catch {
    return [];
  }
}
