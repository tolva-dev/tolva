import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { fixCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const workflow =
  'on: push\npermissions: {}\njobs:\n  a:\n    runs-on: ubuntu-20.04\n    steps:\n      - uses: actions/checkout@v7\n';

async function repo() {
  const root = await temporaryDirectory('tolva-fix-');
  await writeFiles(root, {
    '.github/workflows/ci.yml': workflow,
    LICENSE: '',
    'README.md': '',
    '.github/dependabot.yml':
      'version: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n',
  });
  return root;
}

async function fix(root: string, ...argv: string[]) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(
    ['fix', ...argv],
    [fixCommand(builtinModules, async () => fakeForge())] as never,
    io,
  );
  return { code, out: io.out.join('\n') };
}

describe('quality:fix', () => {
  it('fixes deterministic signals in the working tree and confirms they are gone', async () => {
    const root = await repo();
    const { code, out } = await fix(root);
    expect(code).toBe(0);
    expect(out).toMatch(/fixed\s+ci\/retired-runner/);
    expect(out).toMatch(/fixed\s+actions\/unpinned-action/);
    const content = await readFile(join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(content).toContain('runs-on: ubuntu-24.04');
    expect(content).toContain(`actions/checkout@${'c'.repeat(40)} # v7`);
    expect(out).toContain('done     write .github/workflows/ci.yml');
  });

  it('fixes only the given fingerprints, and writes nothing on --dry-run', async () => {
    const root = await repo();
    const { out } = await fix(root, '--dry-run', '--json');
    const results = JSON.parse(out).result.results as { fingerprint: string; rule: string }[];
    expect(await readFile(join(root, '.github/workflows/ci.yml'), 'utf8')).toBe(workflow);
    const runner = results.find((r) => r.rule === 'ci/retired-runner')?.fingerprint ?? '';
    await fix(root, runner);
    const content = await readFile(join(root, '.github/workflows/ci.yml'), 'utf8');
    expect(content).toContain('ubuntu-24.04');
    expect(content).toContain('actions/checkout@v7\n');
  });

  it('says so when nothing can be fixed', async () => {
    const root = await temporaryDirectory('tolva-fix-');
    await writeFiles(root, { LICENSE: '', 'README.md': '' });
    expect((await fix(root)).out).toBe('No deterministic fixes apply.');
  });

  it('runs tools at the working tree before and after fixing', async () => {
    const root = await repo();
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    await run(['fix'], [fixCommand([toyModule], async () => fakeForge())] as never, io);
    const measured = { root, revision: undefined, runs: ['toy 1.2.3'] };
    expect(calls).toEqual([measured, measured]);
  });
});
