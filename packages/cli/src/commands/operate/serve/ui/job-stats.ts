import type { EventOf } from './pull-model.ts';
import { outcomes } from './overview-work.ts';

type Run = EventOf<'command/run'>;

/** One command's runs in the window: outcomes, error rate, and how long a run takes. */
export interface CommandStats {
  command: string;
  runs: number;
  /** Runs per outcome word: ok, negative, error, waiting. */
  outcomes: Record<string, number>;
  /** error / runs. */
  errorRate: number;
  medianMs: number | null;
  p90Ms: number | null;
  lastAt: string;
}

/** Each command's stats, busiest first, from `command/run` events newest first. */
export function commandStats(runs: readonly Run[]): CommandStats[] {
  const groups = Map.groupBy(runs, (run) => run.payload.command);
  return [...groups.entries()]
    .map(([command, own]) => statsOf(command, own))
    .toSorted((a, b) => b.runs - a.runs || a.command.localeCompare(b.command));
}

/** The same over every command together. */
export function allStats(runs: readonly Run[]): CommandStats {
  return statsOf('all', runs);
}

/** Runs per day, oldest first, with how many ended in an error. */
export function runsPerDay(runs: readonly Run[]): { day: string; runs: number; errors: number }[] {
  const days = Map.groupBy(runs, (run) => run.at.slice(0, 10));
  return [...days.entries()]
    .map(([day, own]) => ({ day, runs: own.length, errors: own.filter(isError).length }))
    .toSorted((a, b) => a.day.localeCompare(b.day));
}

/** The value at share `q` (0..1) of sorted numbers, nearest rank. */
export function quantile(sorted: readonly number[], q: number): number | null {
  if (sorted.length === 0) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)] ?? null;
}

function statsOf(command: string, runs: readonly Run[]): CommandStats {
  const words = runs.map((run) => outcomes[run.payload.code] ?? 'error');
  const counts = Object.fromEntries(
    outcomes.map((word) => [word, words.filter((w) => w === word).length]),
  );
  const durations = runs.flatMap((run) => run.payload.durationMs ?? []).toSorted((a, b) => a - b);
  return {
    command,
    runs: runs.length,
    outcomes: counts,
    errorRate: runs.length === 0 ? 0 : runs.filter(isError).length / runs.length,
    medianMs: quantile(durations, 0.5),
    p90Ms: quantile(durations, 0.9),
    lastAt: runs[0]?.at ?? '',
  };
}

function isError(run: Run): boolean {
  return (outcomes[run.payload.code] ?? 'error') === 'error';
}

/** A duration as people read it: `850 ms`, `12.4 s`, `3.2 m`. */
export function durationText(ms: number | null): string {
  if (ms === null) return '-';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return ms < 60_000 ? `${(ms / 1000).toFixed(1)} s` : `${(ms / 60_000).toFixed(1)} m`;
}

/** A share as a whole percentage; `-` when there is nothing to divide. */
export function percent(share: number | null): string {
  return share === null ? '-' : `${Math.round(share * 100)}%`;
}
