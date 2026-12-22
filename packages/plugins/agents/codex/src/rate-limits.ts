import type { Billing, RateWindow } from '@tolva/agents';

interface CodexWindow {
  used_percent?: number;
  window_minutes?: number;
  /** Seconds since the epoch. */
  resets_at?: number;
  resets_in_seconds?: number;
}

/** A rollout's `token_count` payload: what Codex knows of the login's plan and its windows. */
export interface TokenCount {
  rate_limits?: {
    primary?: CodexWindow | null;
    secondary?: CodexWindow | null;
    plan_type?: string | null;
  } | null;
}

/** A ChatGPT login reports its plan and windows; an API key reports none and is metered. */
export function billingOf({ rate_limits: limits }: TokenCount, now = new Date()): Billing {
  if (!limits?.plan_type) return { mode: 'metered' };
  const windows = [limits.primary, limits.secondary].flatMap((window) =>
    window?.used_percent === undefined ? [] : [windowOf(window, window.used_percent, now)],
  );
  return { mode: 'subscription', plan: limits.plan_type, ...(windows.length > 0 && { windows }) };
}

function windowOf(window: CodexWindow, usedPercent: number, now: Date): RateWindow {
  const minutes = window.window_minutes;
  const resets = resetsAt(window, now);
  return {
    name: nameOf(minutes),
    usedPercent,
    ...(resets && { resetsAt: resets }),
    ...(minutes !== undefined && { windowMinutes: minutes }),
  };
}

function resetsAt({ resets_at: at, resets_in_seconds: inSeconds }: CodexWindow, now: Date) {
  if (at !== undefined) return new Date(at * 1000).toISOString();
  return inSeconds === undefined
    ? undefined
    : new Date(now.getTime() + inSeconds * 1000).toISOString();
}

function nameOf(minutes: number | undefined): string {
  if (minutes === 300) return 'session';
  if (minutes === 7 * 24 * 60) return 'weekly';
  return minutes === undefined ? 'window' : `${Math.round(minutes / 60)}h`;
}
