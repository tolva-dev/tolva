import type { EventQuery, Module, RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeIo, memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { entryOf } from '../../../runtime/registry.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { checkCommand } from './index.ts';

const actions = entryOf(builtins, 'modules', 'actions') as Module;

const workflow = [
  'on: push',
  'jobs:',
  '  test:',
  '    steps:',
  ...Array.from({ length: 6 }, (_, i) => `      - uses: example/action-${i}@v1`),
  '    timeout-minutes: 5',
].join('\n');

const files = { '.github/workflows/ci.yml': workflow };
const baseFiles = { '.github/workflows/ci.yml': workflow.split('\n').slice(0, 9).join('\n') };
const sources = {
  workingTree: () => memoryFs(files),
  revision: async () => memoryFs(baseFiles),
  history: async () => [],
};
const commands = [checkCommand([actions], sources)];

async function check(argv: string[], io = fakeIo()) {
  const code = await run(['check', ...argv], commands as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('quality:check', () => {
  it('records the snapshot, then only counts while the signals stay the same', async () => {
    const events: RunEvent[] = [];
    const scope = { repo: 'o/r', subject: { kind: 'repository' as const }, version: 'c1' };
    const recording = [checkCommand([actions], { ...sources, scope: async () => scope })];
    const history = (query: EventQuery) =>
      events.filter((event) => event.kind === query.kind).reverse();
    const io = () => fakeIo({}, { events: (event) => events.push(event), history });
    await run(['check', '--json'], recording as never, io());
    await run(['check', '--json'], recording as never, io());
    const snapshots = events.filter((event) => event.kind === 'signal/snapshot');
    expect(snapshots.map((event) => 'signals' in event.payload)).toEqual([true, false]);
    expect(snapshots[0]).toMatchObject({ repo: 'o/r', version: 'c1' });
    expect(events.map((event) => event.payload)).toContainEqual({
      indicator: 'actions/unpinned-action',
      value: 6,
      status: 'ok',
      baseStatus: null,
    });
  });

  it('renders aspects, indicators, and the first signals as a table', async () => {
    const { code, out } = await check([]);
    expect(code).toBe(0);
    expect(out).toContain('security (normal)');
    expect(out).toMatch(/actions\/unpinned-action\s+6 {2}drawdown 0\/3\s+ok/);
    expect(out).toContain('.github/workflows/ci.yml:5  example/action-0 is pinned to "v1"');
    expect(out).toContain('… 1 more (use --json)');
    expect(out).toMatch(/actions\/missing-permissions\s+1/);
  });

  it('prints the report as a JSON envelope with --format json', async () => {
    const { out } = await check(['--format', 'json']);
    const envelope = JSON.parse(out);
    expect(envelope.schema).toBe('tolva.quality.check/v1');
    const security = envelope.result.aspects.find((a: { id: string }) => a.id === 'security');
    expect(security.indicators[0].signals).toHaveLength(6);
  });

  it('prints SARIF with fingerprints and locations', async () => {
    const sarif = JSON.parse((await check(['--format', 'sarif'])).out);
    const [result] = sarif.runs[0].results;
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(5);
    expect(result).toMatchObject({ ruleId: 'actions/unpinned-action', level: 'warning' });
    expect(result.partialFingerprints.tolva).toHaveLength(16);
    expect(result.locations[0].physicalLocation.region.startLine).toBe(5);
  });

  it('selects rules from positionals', async () => {
    const { out } = await check(['actions/missing-permissions', '--json']);
    const ids = JSON.parse(out).result.aspects[0].indicators.map((i: { id: string }) => i.id);
    expect(ids).toEqual(['actions/missing-permissions']);
  });

  it('exits with 1 when --fail-on matches', async () => {
    expect((await check(['--fail-on', 'any'])).code).toBe(1);
    expect((await check(['--fail-on', 'breach'])).code).toBe(0);
  });

  it.each([
    [['--format', 'xml'], '--format must be one of'],
    [['--fail-on', 'new'], 'needs --diff <base>'],
    [['--fail-on', 'some'], '--fail-on must be one of'],
  ])('rejects %j', async (argv, message) => {
    const { code, err } = await check(argv);
    expect(code).toBe(2);
    expect(err).toContain(message);
  });

  it('honours modules disabled in the repository configuration', async () => {
    const io = fakeIo({ '/work/.tolva/config.yml': 'modules:\n  actions: false\n' });
    const { out } = await check([], io);
    expect(out).toBe('Skipped modules:\n  actions (disabled)');
  });

  it('says so when no module applies', async () => {
    const empty = [checkCommand([actions], { ...sources, workingTree: () => memoryFs({}) })];
    const io = fakeIo();
    await run(['check'], empty as never, io);
    expect(io.out[0]).toBe('Skipped modules:\n  actions (not applicable)');
  });
});

describe('quality:check --diff', () => {
  it('marks signals new against the base and lists them first', async () => {
    const { out } = await check(['--diff', 'main']);
    expect(out).toContain('Compared with main');
    expect(out).toMatch(/actions\/unpinned-action\s+6 \(base 5\)/);
    expect(out).toContain('+ medium .github/workflows/ci.yml:10  example/action-5');
  });

  it('carries diff details in JSON and SARIF', async () => {
    const report = JSON.parse((await check(['--diff', 'main', '--json'])).out).result;
    expect(report.base).toBe('main');
    expect(report.aspects[0].indicators[0].baseStatus).toBe('ok');
    const sarif = JSON.parse((await check(['--diff', 'main', '--format', 'sarif'])).out);
    const states = sarif.runs[0].results.map((r: { baselineState: string }) => r.baselineState);
    expect(states.filter((state: string) => state === 'new')).toHaveLength(1);
  });

  it('fails on new signals only when there are any', async () => {
    expect((await check(['--diff', 'main', '--fail-on', 'new'])).code).toBe(1);
    const same = { ...sources, revision: async () => memoryFs(files) };
    const io = fakeIo();
    expect(
      await run(
        ['check', '--diff', 'main', '--fail-on', 'new'],
        [checkCommand([actions], same)] as never,
        io,
      ),
    ).toBe(0);
  });

  it('lists signals resolved since the base', async () => {
    const reversed = {
      ...sources,
      workingTree: () => memoryFs(baseFiles),
      revision: async () => memoryFs(files),
    };
    const io = fakeIo();
    await run(['check', '--diff', 'main'], [checkCommand([actions], reversed)] as never, io);
    expect(io.out[0]).toContain('Resolved (1)');
    expect(io.out[0]).toContain('    - medium .github/workflows/ci.yml:10  example/action-5');
  });

  it('runs tools at the working tree and at the base revision', async () => {
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { system });
    await run(['check', '--diff', 'main'], [checkCommand([toyModule], sources)] as never, io);
    expect(calls).toEqual([
      { root: '/work', revision: undefined, runs: ['toy 1.2.3'] },
      { root: '/work', revision: 'main', runs: ['toy 1.2.3'] },
    ]);
  });
});

describe('quality:check with history', () => {
  it('measures drawdown and status against recorded values', async () => {
    const history = async () => [
      { commit: 'a', recordedAt: '', values: { 'actions/unpinned-action': 6 } },
      { commit: 'b', recordedAt: '', values: { 'actions/unpinned-action': 2 } },
    ];
    const io = fakeIo();
    await run(['check', '--json'], [checkCommand([actions], { ...sources, history })] as never, io);
    const { aspects } = JSON.parse(io.out[0] as string).result;
    const indicator = aspects.find((a: { id: string }) => a.id === 'security').indicators[0];
    expect(indicator).toMatchObject({ value: 6, best: 2, drawdown: 4, status: 'breach' });
  });
});
