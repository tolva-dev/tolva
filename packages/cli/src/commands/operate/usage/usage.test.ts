import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { ulid } from '../../../runtime/history/ulid.ts';
import { usageCommand } from './index.ts';
import { tokens } from './render.ts';

const event = (at: string, number: number, kind: string, payload: object): RunEvent =>
  ({
    ...{ id: ulid(Date.parse(at)), run: `r${number}`, at, repo: 'o/a' },
    ...{ subject: { kind: 'pull', number }, version: null, kind, v: 1, payload },
  }) as RunEvent;

const usage = (costUsd: number) => ({
  ...{ calls: 1, inputTokens: 12_000, outputTokens: 300, cacheReadTokens: 9000 },
  costUsd,
});

function seeded() {
  const log = openRunLog(':memory:');
  [
    event('2026-11-20T00:00:00.000Z', 1, 'agent/report', {
      ...{ stage: 'improve', agent: 'claude', outcome: 'ran', model: 'opus' },
      usage: usage(2),
    }),
    event('2026-11-21T00:00:00.000Z', 2, 'agent/report', {
      ...{ stage: 'review', agent: 'claude', outcome: 'ran' },
      usage: usage(0.5),
    }),
    event('2026-11-22T00:00:00.000Z', 3, 'pull/outcome', {
      ...{ outcome: 'merged', origin: 'improve' },
      at: '2026-11-22T00:00:00Z',
    }),
  ].forEach((each) => log.append(each));
  return { ...log, close: () => undefined };
}

async function usageOf(...argv: string[]) {
  const io = fakeIo();
  const command = usageCommand(seeded, () => new Date('2026-11-30T00:00:00Z'));
  const code = await run(['operate:usage', ...argv], [command] as never, io);
  return { code, out: io.out.join('\n') };
}

describe('operate:usage', () => {
  it('prints totals, the cost per merged improvement, and a table per dimension', async () => {
    const { code, out } = await usageOf();
    expect(code).toBe(0);
    const lines = out.split('\n');
    expect(lines.slice(0, 3)).toEqual([
      'Since 2026-10-31T00:00:00.000Z',
      '2 calls, 24.0k in (18.0k cached), 600 out, $2.50',
      'Per merged improvement: $2.00 (1 merged, Improve spent $2.00)',
    ]);
    expect(out).toMatch(/By stage\n\s+calls.*\nimprove\s+1\s+12\.0k\s+9\.0k\s+300\s+\$2\.00/);
    expect(out).toMatch(/Top subjects\n.*\no\/a pull\/1 /);
  });

  it('gives the summary as JSON, for one subject', async () => {
    const { out } = await usageOf('--json', '--subject', 'pull/2', '--since', '2026-11-01');
    const { result } = JSON.parse(out);
    expect(result).toMatchObject({
      since: '2026-11-01T00:00:00.000Z',
      totals: { calls: 1, costUsd: 0.5 },
      groups: { model: [{ key: 'unknown' }] },
    });
  });

  it('says when nothing was recorded, and refuses a bad subject or date', async () => {
    expect((await usageOf('--repo', 'o/c')).out).toBe(
      'No agent calls recorded since 2026-10-31T00:00:00.000Z.',
    );
    expect((await usageOf('--since', 'soon')).code).toBe(2);
    expect((await usageOf('--subject', 'pr-1')).code).toBe(2);
  });
});

describe('tokens', () => {
  it.each([
    [999, '999'],
    [1500, '1.5k'],
    [2_340_000, '2.3M'],
  ])('%d reads as %s', (count, text) => {
    expect(tokens(count)).toBe(text);
  });
});
