import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Module, RunEvent } from '@tolva/core';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { ulid } from '../../../runtime/history/ulid.ts';
import { tradeoffCommand, type TradeoffDeps } from './index.ts';

const rule = (id: string, aspect: 'maintainability' | 'performance-efficiency') => ({
  ...{ id, aspect, summary: id, severity: 'low' as const, uses: [], detect: () => [] },
});
const modules: Module[] = [
  {
    ...{ id: 'm', summary: 'M', appliesTo: () => true, providers: [] },
    rules: [rule('lint/x', 'maintainability'), rule('perf/slow', 'performance-efficiency')],
  },
];

const entry = (n: number, lint: number, perf: number) => ({
  commit: `c${n}`,
  recordedAt: `2026-11-0${n}T00:00:00.000Z`,
  values: { 'lint/x': lint, 'perf/slow': perf },
});
const history = async () => [entry(1, 12, 3), entry(2, 9, 3), entry(3, 6, 6), entry(4, 6, 9)];

const event = (kind: string, pull: number, at: string, payload: object): RunEvent =>
  ({
    ...{ id: ulid(Date.parse(at)), run: 'r', at, repo: 'o/a', v: 1, kind, payload },
    ...{ subject: { kind: 'pull', number: pull }, version: kind === 'pull/outcome' ? null : 'h' },
  }) as RunEvent;

function seeded() {
  const log = openRunLog(':memory:');
  const result = {
    status: 'success',
    band: 0.5,
    change: [],
    offsets: [],
    requirements: [],
    lowered: [],
  };
  const delta = { id: 'lint/x', aspect: 'maintainability', unit: 'signals', base: 3, head: 0 };
  [
    event('tradeoff/result', 7, '2026-11-02T00:00:00.000Z', {
      ...{ ...result, net: 1, class: 'improved' },
      deltas: [{ ...delta, delta: -3, scale: 3, weight: 'normal', score: 1 }],
    }),
    event('pull/outcome', 7, '2026-11-03T00:00:00.000Z', {
      ...{ outcome: 'merged', origin: 'improve', at: '2026-11-03T00:00:00Z', commit: 'c2' },
    }),
  ].forEach((each) => log.append(each));
  return { ...log, close: () => undefined };
}

async function output(argv: string[], deps: TradeoffDeps = {}) {
  const root = await mkdtemp(join(tmpdir(), 'tolva-tradeoff-'));
  await writeFiles(root, {
    '.tolva/purpose.md': '# Purpose\n\n## Qualities\n\n- maintainability: high\n',
  });
  const io = fakeIo({}, { cwd: root });
  const locate: TradeoffDeps['locate'] = async (ctx) => ({ repo: 'o/a', root, ctx });
  const command = tradeoffCommand({ modules, history, openLog: seeded, locate, ...deps });
  const code = await run(['quality:tradeoff', ...argv], [command] as never, io);
  return { code, out: io.out.join('\n') };
}

describe('quality:tradeoff', () => {
  it('prints the aspects, who paid, the movers, and the merges', async () => {
    const { code, out } = await output([]);
    expect(code).toBe(0);
    expect(out).toContain(
      'Aspects over the last 4 recorded commits: net +10 improved, trend better (+3.5/commit)',
    );
    expect(out).toMatch(/maintainability \(high\)\s+\+12 {2}better/);
    expect(out).toMatch(/performance-efficiency \(normal\)\s+-2 {2}worse/);
    expect(out).toContain(
      'maintainability +12 paid by performance-efficiency -2 (1 opposite moves)',
    );
    expect(out).toMatch(/lint\/x\s+12 → 6 signals\s+\+12/);
    expect(out).toMatch(/#7\s+\+1 {2}improved/);
  });

  it('gives the per-commit points and merges as JSON, within the window', async () => {
    const { out } = await output(['--json', '--window', '2', '--merges', '1']);
    const result = JSON.parse(out).result;
    expect(result).toMatchObject({ repo: 'o/a', window: 2, commits: 2, net: -1, class: 'worse' });
    expect(result.points.map((point: { commit: string }) => point.commit)).toEqual(['c3', 'c4']);
    expect(result.merges).toMatchObject([{ pull: 7, net: 1, aspects: { maintainability: 1 } }]);
  });

  it('refuses a window that is not a positive whole number', async () => {
    expect((await output(['--window', '0'])).code).not.toBe(0);
  });

  it('says when nothing is recorded', async () => {
    const { out } = await output([], { history: async () => [] });
    expect(out).toBe('No recorded history yet; run quality:record on the default branch');
  });
});
