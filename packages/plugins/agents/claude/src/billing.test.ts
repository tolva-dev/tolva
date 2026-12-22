import { readFile } from 'node:fs/promises';
import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { claudeBilling, type ClaudeEvent } from './billing.ts';
import { claudeAgent } from './claude.ts';
import { parseClaude } from './parse.ts';

const recorded = () => readFile(new URL('recorded/stream.jsonl', import.meta.url), 'utf8');

const output = (stdout: string) => ({ stdout, stderr: '', exitCode: 0, timedOut: false });

const init = (apiKeySource: string): ClaudeEvent => ({
  type: 'system',
  subtype: 'init',
  apiKeySource,
});

const limit = (unifiedWindows: Record<string, { utilization: number }>): ClaudeEvent => ({
  type: 'rate_limit_event',
  rate_limit_info: { unifiedWindows },
});

describe('claude billing', () => {
  it('reads a subscription and its weekly window from a recorded `stream-json` run', async () => {
    expect(parseClaude(output(await recorded()))).toMatchObject({
      ok: true,
      message: 'OK',
      session: '00000000-0000-4000-8000-000000000001',
      usage: { inputTokens: 6651, outputTokens: 39, costUsd: 0.0008691 },
      billing: {
        mode: 'subscription',
        windows: [
          {
            name: 'weekly',
            usedPercent: 26,
            resetsAt: '2026-12-11T10:00:00.000Z',
            windowMinutes: 10_080,
          },
        ],
      },
    });
  });

  it.each([
    ['an API key', [init('ANTHROPIC_API_KEY')], { mode: 'metered' }],
    [
      'Bedrock',
      [init('none'), { type: 'result', modelUsage: { m: { provider: 'bedrock' } } }],
      { mode: 'metered' },
    ],
    ['no init event', [{ type: 'result' }], undefined],
    [
      'the latest window of each name',
      [
        init('none'),
        limit({ five_hour: { utilization: 0.1 } }),
        limit({ five_hour: { utilization: 0.42 }, seven_day_opus: { utilization: 0.05 } }),
      ],
      {
        mode: 'subscription',
        windows: [
          { name: 'session', usedPercent: 42, windowMinutes: 300 },
          { name: 'weekly-opus', usedPercent: 5, windowMinutes: 10_080 },
        ],
      },
    ],
  ])('reads %s', (_, events, billing) => {
    expect(claudeBilling(events)).toEqual(billing);
  });

  it('asks for the plan once per runner, keeping only its subscription type', async () => {
    const stream = await recorded();
    const status = JSON.stringify({
      loggedIn: true,
      email: 'someone@example.com',
      subscriptionType: 'max',
    });
    const run = vi.fn<RunProcess>(async ({ args }) => output(args[0] === 'auth' ? status : stream));
    const claude = claudeAgent(run, {});
    await claude.run({ cwd: '/w', prompt: 'p' });
    const result = await claude.run({ cwd: '/w', prompt: 'p' });
    expect(result.billing).toMatchObject({ mode: 'subscription', plan: 'max' });
    expect(JSON.stringify(result)).not.toContain('example.com');
    expect(run.mock.calls.filter(([input]) => input.args[0] === 'auth')).toHaveLength(1);
  });
});
