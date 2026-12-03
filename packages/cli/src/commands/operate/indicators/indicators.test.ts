import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { HistoryEntry } from '@tolva/core';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { indicatorValue } from '../../../runtime/history/run-log.fixtures.ts';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { daemonClone } from '../repository-root.fixtures.ts';
import { indicatorsCommand } from './index.ts';

const value = (at: string, commit: string, indicator: string, amount: number, pull?: number) =>
  indicatorValue({ at, repo: 'o/a', commit, indicator, value: amount, ...(pull && { pull }) });

function seeded() {
  const log = openRunLog(':memory:');
  [
    value('2026-11-01T00:00:00.000Z', 'c1', 'unused/export', 3),
    value('2026-11-02T00:00:00.000Z', 'c2', 'unused/export', 1),
    value('2026-11-03T00:00:00.000Z', 'c3', 'unused/export', 2),
    value('2026-11-03T00:00:00.000Z', 'h', 'unused/export', 9, 7),
  ].forEach((event) => log.append(event));
  return { ...log, close: () => undefined };
}

const upPlugin = `export default { name: 'up', modules: [{ id: 'up', summary: 'Up', appliesTo: () => false, providers: [],
  rules: [{ id: 'up/score', summary: 'Score', aspect: 'usability', severity: 'low', uses: [], detect: () => [],
    metric: { direction: 'up', unit: 'points', value: () => 0 } }] }] };`;

function scores() {
  const log = openRunLog(':memory:');
  ['o/a', 'o/b']
    .map((repo) =>
      indicatorValue({
        at: '2026-11-01T00:00:00.000Z',
        repo,
        commit: 'c1',
        indicator: 'up/score',
        value: 1,
      }),
    )
    .forEach((event) => log.append(event));
  return { ...log, close: () => undefined };
}

const history: HistoryEntry[] = [
  { commit: 'c0', recordedAt: '2026-10-30T00:00:00.000Z', values: { 'unused/export': 5 } },
];

async function indicatorsOf(argv: string[], env: Record<string, string> = {}, log = seeded) {
  const io = fakeIo({}, { env });
  const command = indicatorsCommand(log, async () => history);
  const code = await run(['operate:indicators', ...argv], [command] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('operate:indicators', () => {
  it('gives default-branch series with history values when the repository is checked out', async () => {
    const { env } = await daemonClone('o/a');
    const { code, out, err } = await indicatorsOf(['--json', '--repo', 'o/a'], env);
    expect(err).toBe('');
    expect(code).toBe(0);
    const { result } = JSON.parse(out);
    expect(result).toMatchObject({
      since: null,
      series: [{ repo: 'o/a', indicator: 'unused/export', direction: 'down', latest: 2, best: 1 }],
    });
    expect(result.series[0].points.map((p: { value: number }) => p.value)).toEqual([5, 3, 1, 2]);
    expect(result.series[0].points[0]).toEqual({
      at: '2026-10-30T00:00:00.000Z',
      commit: 'c0',
      value: 5,
      status: null,
    });
  });

  it('reads only the run log without a checkout, within the window', async () => {
    const { out } = await indicatorsOf(['--repo', 'o/a', '--since', '2026-11-02']);
    expect(out.split('\n')).toEqual([
      'repository  indicator      points  latest  best  drawdown  trend',
      'o/a         unused/export  2       2       1     1         -',
    ]);
  });

  it('takes the direction from the rules of each repository at its default branch', async () => {
    const { env, root } = await daemonClone('o/a');
    await writeFiles(root, { '.tolva/config.yml': 'plugins: [./up.mjs]\n', 'up.mjs': upPlugin });
    const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args]);
    git('add', '.');
    git(
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@t',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'up',
    );
    const { out } = await indicatorsOf(['--json'], env, scores);
    const { series } = JSON.parse(out).result;
    expect(series.map((s: { repo: string; direction: string }) => [s.repo, s.direction])).toEqual([
      ['o/a', 'up'],
      ['o/b', 'down'],
    ]);
  });

  it('says when nothing was recorded, and refuses a bad date or repository', async () => {
    expect((await indicatorsOf(['--repo', 'o/none'])).out).toBe('No indicator values recorded.');
    expect((await indicatorsOf(['--since', 'soon'])).code).toBe(2);
    expect((await indicatorsOf(['--repo', '../x'])).code).toBe(2);
  });
});
