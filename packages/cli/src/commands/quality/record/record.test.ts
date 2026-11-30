import { describe, expect, it } from 'vitest';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { actionsApi, actionsWorkflow, fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { recordCommand } from './index.ts';

const commands = [recordCommand(builtinModules, async () => fakeForge())] as never;

const workflow =
  'on: push\npermissions: {}\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@v7\n';

async function record(root: string, ...args: string[]) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(['quality:record', ...args], commands, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('quality:record', () => {
  it('records HEAD once and pushes the history branch', async () => {
    const { root, git } = await repositoryWithRemote({ '.github/workflows/ci.yml': workflow });
    const head = git('rev-parse', 'HEAD');
    const first = await record(root);
    expect(first.code).toBe(0);
    expect(first.out).toMatch(new RegExp(`Recorded \\d+ indicators for ${head.slice(0, 7)}`));
    expect(first.out).toMatch(/done +push tolva\/history/);
    expect((await readHistory(root))[0]).toMatchObject({
      commit: head,
      values: { 'actions/unpinned-action': 1 },
    });
    expect(git('ls-remote', 'origin', 'tolva/history')).toContain('refs/heads/tolva/history');
    expect((await record(root)).out).toBe(`${head.slice(0, 7)} is already recorded`);
  });

  it('plans effects without writing on --dry-run', async () => {
    const { root } = await repositoryWithRemote({ '.github/workflows/ci.yml': workflow });
    const io = fakeIo({}, { cwd: root });
    await run(['quality:record', '--dry-run', '--json'], commands, io);
    const effects = JSON.parse(io.out[0] as string).effects;
    expect(effects.map((e: { kind: string; applied: boolean }) => [e.kind, e.applied])).toEqual([
      ['record-history', false],
      ['push', false],
    ]);
    expect(await readHistory(root)).toEqual([]);
  });

  it('records locally without pushing on --local', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    expect((await record(root, '--local')).code).toBe(0);
    expect(git('ls-remote', 'origin', 'tolva/history')).toBe('');
    expect(await readHistory(root)).toHaveLength(1);
  });

  it('refuses to push without a forge credential', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const io = fakeIo({}, { cwd: root });
    const forgeless = recordCommand(builtinModules, async () => Promise.reject(new Error('none')));
    expect(await run(['quality:record'], [forgeless] as never, io)).toBe(2);
    expect(io.err.join('\n')).toContain('record with --local');
    expect(git('ls-remote', 'origin', 'tolva/history')).toBe('');
  });

  it('runs tools at the recorded commit', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    const command = recordCommand([toyModule], async () => fakeForge());
    expect(await run(['quality:record', '--local'], [command] as never, io)).toBe(0);
    expect(calls).toEqual([{ root, revision: git('rev-parse', 'HEAD'), runs: ['toy 1.2.3'] }]);
    expect((await readHistory(root))[0]?.values).toMatchObject({ 'toy/line': 1 });
  });

  it('refuses to record a dirty working tree', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a' });
    await writeFiles(root, { 'a.txt': 'changed' });
    expect(await record(root)).toMatchObject({
      code: 2,
      err: expect.stringContaining('uncommitted changes'),
    });
  });
});

describe('quality:record artifacts', () => {
  it('downloads the commit CI artifacts from the detected CI when no directory is given', async () => {
    const { root, git } = await repositoryWithRemote({
      'src/a.ts': 'export const a = 1;\n',
      ...actionsWorkflow,
    });
    const head = git('rev-parse', 'HEAD');
    const junit =
      '<testsuite><testcase classname="a" name="breaks"><failure/></testcase><testcase classname="a" name="works"/></testsuite>';
    const api = actionsApi({
      'tolva-tests': { 'junit.xml': junit },
      'tolva-coverage': { 'lcov.info': 'SF:src/a.ts\nDA:1,1\nend_of_record\n' },
    });
    const forge = fakeForge({ api });
    const io = fakeIo({}, { cwd: root });
    await run(
      ['quality:record', '--local'],
      [recordCommand(builtinModules, async () => forge)] as never,
      io,
    );
    expect(api.json).toHaveBeenCalledWith(`/actions/runs?head_sha=${head}&per_page=20`);
    const [entry] = await readHistory(root);
    expect(entry?.values['coverage/lines']).toBe(100);
    expect(entry?.failedTests).toEqual(['a > breaks']);
  });
});
