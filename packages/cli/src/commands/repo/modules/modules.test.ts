import { describe, expect, it } from 'vitest';
import { fakeIo, memoryFs } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { modulesCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

const files = { 'Gemfile.lock': '', '.circleci/config.yml': 'version: 2.1\n' };
const commands = [modulesCommand(builtinModules, () => memoryFs(files))];

describe('repo:modules', () => {
  it('lists facts, modules with their state, and rules', async () => {
    const io = fakeIo({ '/work/.tolva/config.yml': 'modules:\n  repository: false\n' });
    expect(await run(['repo:modules'], commands as never, io)).toBe(0);
    const out = io.out[0] ?? '';
    expect(out).toContain('  package managers bundler');
    expect(out).toContain('  languages        -');
    expect(out).toContain('repository (disabled)');
    expect(out).toContain('actions (does not apply)');
    expect(out).toContain('circleci (applies)');
    expect(out).toContain('ci (does not apply)');
    expect(out).toMatch(/ci\/circleci-legacy-config\s+reliability\s+high/);
  });

  it('returns the same data as JSON', async () => {
    const io = fakeIo();
    await run(['repo:modules', '--json'], commands as never, io);
    const result = JSON.parse(io.out[0] as string).result;
    expect(result.modules.map((m: { id: string; applies: boolean }) => [m.id, m.applies])).toEqual([
      ['repository', true],
      ['features', true],
      ['coverage', true],
      ['bench', true],
      ['types', false],
      ['metrics', true],
      ['notes', true],
      ['complexity', false],
      ['duplicates', false],
      ['architecture', false],
      ['smells', false],
      ['unused', false],
      ['docs', true],
      ['runtime', true],
      ['shell', false],
      ['lint', false],
      ['patterns', false],
      ['manifest', true],
      ['lockfile', true],
      ['tests', true],
      ['sarif', true],
      ['secrets', true],
      ['vulnerabilities', true],
      ['community', true],
      ['licenses', true],
      ['circleci', true],
      ['actions', false],
      ['ci', false],
      ['workflows', false],
      ['gitlab-ci', false],
      ['bitbucket-pipelines', false],
      ['container', true],
    ]);
  });
});
