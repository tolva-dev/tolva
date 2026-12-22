import { describe, expect, it } from 'vitest';
import { artifactsFrom, directoryArtifacts } from '@tolva/runtime/forge/artifacts.ts';
import { writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { commands } from '../../../registry.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

describe('directoryArtifacts', () => {
  it('reads every file of an artifact directory by relative path', async () => {
    const root = await temporaryDirectory('tolva-artifacts-');
    await writeFiles(root, {
      'tolva-coverage/lcov.info': 'x',
      'tolva-coverage/nested/b.info': 'y',
    });
    const files = await directoryArtifacts(root).get('tolva-coverage');
    expect(Object.fromEntries(files ?? [])).toEqual({ 'lcov.info': 'x', 'nested/b.info': 'y' });
    expect(await directoryArtifacts(root).get('missing')).toBeUndefined();
    expect(await artifactsFrom(root, undefined).get('tolva-coverage')).toBeUndefined();
  });

  it('feeds quality:check --artifacts', async () => {
    const root = await temporaryDirectory('tolva-artifacts-');
    await writeFiles(root, {
      'src/a.ts': '',
      'artifacts/tolva-coverage/lcov.info': 'SF:src/a.ts\nDA:1,1\nDA:2,0\nend_of_record\n',
    });
    const io = fakeIo({}, { cwd: root });
    await run(['check', 'coverage', '--artifacts', 'artifacts', '--json'], commands, io);
    const indicator = JSON.parse(io.out[0] as string).result.aspects[0].indicators[0];
    expect(indicator).toMatchObject({ id: 'coverage/lines', value: 50, unit: '%' });
  }, 30_000);
});

describe('quality:check --diff with artifacts', () => {
  it('does not count signals of indicators the base could not measure as new', async () => {
    const { repositoryWithRemote } = await import('@tolva/runtime/git/git.fixtures.ts');
    const { root } = await repositoryWithRemote({ 'src/a.ts': '' });
    await writeFiles(root, {
      'artifacts/tolva-coverage/lcov.info': 'SF:src/a.ts\nDA:1,0\nend_of_record\n',
    });
    const io = fakeIo({}, { cwd: root });
    const argv = [
      'check',
      'coverage',
      '--diff',
      'HEAD',
      '--artifacts',
      'artifacts',
      '--fail-on',
      'new',
      '--json',
    ];
    expect(await run(argv, commands, io)).toBe(0);
    const indicator = JSON.parse(io.out[0] as string).result.aspects[0].indicators[0];
    expect(indicator).toMatchObject({ base: null, baseStatus: null });
    expect(indicator.signals[0].diff).toBe('unknown');
  }, 30_000);
});
