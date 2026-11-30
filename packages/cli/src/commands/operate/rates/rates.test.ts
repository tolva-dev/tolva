import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { ulid } from '../../../runtime/history/ulid.ts';
import { ratesCommand } from './index.ts';

const event = (at: string, repo: string, number: number, payload: object): RunEvent =>
  ({
    id: ulid(Date.parse(at)),
    run: 'r',
    at,
    repo,
    subject: { kind: 'pull', number },
    version: null,
    kind: 'pull/outcome',
    v: 1,
    payload,
  }) as RunEvent;

const improve = { origin: 'improve', rule: 'unused/export' };

function seeded() {
  const log = openRunLog(':memory:');
  [
    event('2026-11-20T00:00:00.000Z', 'o/a', 1, {
      ...improve,
      outcome: 'merged',
      at: '2026-11-10T00:00:00Z',
    }),
    event('2026-11-20T00:00:00.000Z', 'o/a', 2, {
      ...improve,
      outcome: 'merged',
      at: '2026-11-11T00:00:00Z',
    }),
    event('2026-11-20T00:00:00.000Z', 'o/a', 2, {
      ...improve,
      outcome: 'reverted',
      at: '2026-11-12T00:00:00Z',
    }),
    event('2026-11-20T00:00:00.000Z', 'o/a', 3, {
      ...improve,
      outcome: 'closed',
      at: '2026-11-13T00:00:00Z',
    }),
    event('2026-11-20T00:00:00.000Z', 'o/b', 4, {
      origin: 'dependency',
      outcome: 'merged',
      at: '2026-06-01T00:00:00Z',
    }),
  ].forEach((each) => log.append(each));
  return { ...log, close: () => undefined };
}

async function ratesOf(...argv: string[]) {
  const io = fakeIo();
  const command = ratesCommand(seeded, () => new Date('2026-11-30T00:00:00Z'));
  const code = await run(['operate:rates', ...argv], [command] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('operate:rates', () => {
  it('prints counts and rates per repository, origin, and rule over the last 90 days', async () => {
    const { code, out } = await ratesOf();
    expect(code).toBe(0);
    const lines = out.split('\n');
    expect(lines[0]).toBe('Since 2026-09-01T00:00:00.000Z');
    expect(lines[1]).toMatch(/^repository\s+origin\s+rule\s+opened\s+merged/);
    expect(lines[2]).toMatch(
      /^o\/a\s+improve\s+unused\/export\s+0\s+2\s+1\s+1\s+67%\s+50%\s+0\s+-\s+0\s+-$/,
    );
    expect(lines).toHaveLength(3);
  });

  it('gives the rows as JSON, for one repository and window', async () => {
    const { out } = await ratesOf('--json', '--repo', 'o/b', '--since', '2026-01-01');
    expect(JSON.parse(out).result).toMatchObject({
      since: '2026-01-01T00:00:00.000Z',
      rows: [{ repo: 'o/b', origin: 'dependency', rule: null, merged: 1, mergeRate: 1 }],
    });
  });

  it('says when nothing was recorded, and refuses a bad date', async () => {
    expect((await ratesOf('--repo', 'o/c')).out).toBe(
      'Nothing recorded since 2026-09-01T00:00:00.000Z.',
    );
    expect((await ratesOf('--since', 'soon')).code).toBe(2);
  });
});
