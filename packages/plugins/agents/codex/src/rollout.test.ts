import { copyFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { codexAgent } from './codex.ts';
import { billingOf } from './rate-limits.ts';
import { codexHome, rolloutBilling } from './rollout.ts';

const thread = '00000000-0000-4000-8000-00000000000c';

const now = new Date(2026, 11, 6, 21, 15);

async function homeWithRollout(day: Date): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), 'tolva-codex-'));
  onTestFinished(() => rm(home, { recursive: true, force: true }));
  const pad = (value: number) => String(value).padStart(2, '0');
  const dir = join(
    home,
    'sessions',
    `${day.getFullYear()}`,
    pad(day.getMonth() + 1),
    pad(day.getDate()),
  );
  await mkdir(dir, { recursive: true });
  const recorded = new URL('recorded/rollout.jsonl', import.meta.url);
  await copyFile(recorded, join(dir, `rollout-2026-12-06T21-13-50-${thread}.jsonl`));
  return home;
}

const pro = {
  mode: 'subscription',
  plan: 'pro',
  windows: [
    {
      name: 'weekly',
      usedPercent: 54,
      resetsAt: '2026-12-10T07:33:05.000Z',
      windowMinutes: 10_080,
    },
  ],
};

describe('codex rollout billing', () => {
  it("reads the plan and its windows from a recorded rollout's last token_count", async () => {
    expect(await rolloutBilling(await homeWithRollout(now), thread, now)).toEqual(pro);
  });

  it("finds yesterday's rollout of a call that ran past midnight, and none for another thread", async () => {
    const home = await homeWithRollout(new Date(now.getTime() - 86_400_000));
    expect(await rolloutBilling(home, thread, now)).toEqual(pro);
    expect(await rolloutBilling(home, 'other', now)).toBeUndefined();
  });

  it.each([
    ['an API key, which reports no plan', { rate_limits: null }, { mode: 'metered' }],
    [
      'windows that reset in seconds',
      {
        rate_limits: {
          plan_type: 'plus',
          primary: { used_percent: 12, window_minutes: 300, resets_in_seconds: 60 },
        },
      },
      {
        mode: 'subscription',
        plan: 'plus',
        windows: [
          {
            name: 'session',
            usedPercent: 12,
            windowMinutes: 300,
            resetsAt: '2026-12-06T12:16:00.000Z',
          },
        ],
      },
    ],
  ])('reads %s', (_, count, billing) => {
    expect(billingOf(count, new Date('2026-12-06T12:15:00Z'))).toEqual(billing);
  });

  it('looks in $CODEX_HOME, else ~/.codex', () => {
    expect(codexHome({ CODEX_HOME: '/c', HOME: '/h' })).toBe('/c');
    expect(codexHome({ HOME: '/h' })).toBe(join('/h', '.codex'));
    expect(codexHome({})).toBeUndefined();
  });

  it("adds the thread's billing to the result", async () => {
    const stdout = `{"type":"thread.started","thread_id":"${thread}"}\n{"type":"turn.completed"}`;
    const run = vi.fn<RunProcess>(async () => ({
      stdout,
      stderr: '',
      exitCode: 0,
      timedOut: false,
    }));
    const billing = vi.fn(async () => ({ mode: 'subscription' as const, plan: 'pro' }));
    const result = await codexAgent(run, {}, undefined, billing).run({ cwd: '/w', prompt: 'p' });
    expect(result.billing).toEqual({ mode: 'subscription', plan: 'pro' });
    expect(billing).toHaveBeenCalledWith(thread);
  });
});
