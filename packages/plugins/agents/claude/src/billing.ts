import type { Billing, RateWindow } from '@tolva/agents';

/** The events of Claude Code's `--output-format stream-json` that billing reads. */
export interface ClaudeEvent {
  type?: string;
  subtype?: string;
  /** `none` for a claude.ai login; `ANTHROPIC_API_KEY`, `apiKeyHelper`, ... for a key. */
  apiKeySource?: string;
  rate_limit_info?: {
    rateLimitType?: string;
    resetsAt?: number;
    utilization?: number;
    unifiedWindows?: Record<string, { utilization?: number; resetsAt?: number }>;
  };
  modelUsage?: Record<string, { provider?: string }>;
}

/**
 * A claude.ai login (no API key, the first-party API) is a subscription; an API key, Bedrock, or
 * Vertex is metered. The plan's windows come from the rate-limit events, the latest one winning.
 */
export function claudeBilling(events: readonly ClaudeEvent[]): Billing | undefined {
  const init = events.find((event) => event.type === 'system' && event.subtype === 'init');
  if (init?.apiKeySource === undefined) return undefined;
  const providers = events.flatMap((event) =>
    Object.values(event.modelUsage ?? {}).map((model) => model.provider ?? 'firstParty'),
  );
  const firstParty = providers.every((provider) => provider === 'firstParty');
  if (init.apiKeySource !== 'none' || !firstParty) return { mode: 'metered' };
  const windows = rateWindows(events);
  return { mode: 'subscription', ...(windows.length > 0 && { windows }) };
}

function rateWindows(events: readonly ClaudeEvent[]): RateWindow[] {
  const latest = new Map(events.flatMap((event) => windowsOf(event).map((w) => [w.name, w])));
  return [...latest.values()];
}

function windowsOf({ rate_limit_info: info }: ClaudeEvent): RateWindow[] {
  if (!info) return [];
  const named = info.unifiedWindows ?? {
    ...(info.rateLimitType && { [info.rateLimitType]: info }),
  };
  return Object.entries(named).flatMap(([type, window]) =>
    window.utilization === undefined ? [] : [windowOf(type, window.utilization, window.resetsAt)],
  );
}

function windowOf(type: string, utilization: number, resetsAt?: number): RateWindow {
  const known = knownWindows[type];
  return {
    name: known?.name ?? type.replaceAll('_', '-'),
    usedPercent: Math.round(utilization * 1000) / 10,
    ...(resetsAt !== undefined && { resetsAt: new Date(resetsAt * 1000).toISOString() }),
    ...(known && { windowMinutes: known.minutes }),
  };
}

const week = 7 * 24 * 60;

const knownWindows: Record<string, { name: string; minutes: number }> = {
  five_hour: { name: 'session', minutes: 5 * 60 },
  seven_day: { name: 'weekly', minutes: week },
  seven_day_opus: { name: 'weekly-opus', minutes: week },
  seven_day_sonnet: { name: 'weekly-sonnet', minutes: week },
};
