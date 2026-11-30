import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { CoverageCommand, RepoFacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { measureWith } from './remeasure.ts';

const facts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const lcov = 'SF:src/a.ts\nDA:1,1\nend_of_record\n';
const ok: ProcessOutput = { stdout: 'ok', stderr: '', exitCode: 0, timedOut: false };

const context = (run: (input: ProcessInput) => Promise<ProcessOutput>, installed = true) => ({
  ctx: { env: {}, system: { commandExists: () => installed } } as unknown as CommandContext,
  run,
});

async function measured(
  command: CoverageCommand,
  run: (input: ProcessInput) => Promise<ProcessOutput>,
) {
  const { root } = await repositoryWithRemote({ '.gitignore': 'target/\n', 'src/a.ts': 'a\n' });
  const result = await measureWith(root, { command, facts }, context(run));
  const files =
    result.status === 'measured' ? await result.artifacts.get('tolva-coverage') : undefined;
  return { root, result, files: Object.fromEntries(files ?? []) };
}

describe('measureWith', () => {
  it('writes support files into the report directory and reads only the reports', async () => {
    const command: CoverageCommand = {
      id: 'tool',
      applies: async () => true,
      files: () => ({ 'init.gradle': 'allprojects {}' }),
      commands: (directory) => [{ command: 'tool', args: [`--init=${directory}/init.gradle`] }],
    };
    const seen: string[] = [];
    const { result, files } = await measured(command, async ({ args }) => {
      const script = (args[0] ?? '').split('=')[1] ?? '';
      seen.push(await readFile(script, 'utf8'));
      await writeFile(join(script, '..', 'lcov.info'), lcov);
      return ok;
    });
    expect(seen).toEqual(['allprojects {}']);
    expect(result).toMatchObject({
      status: 'measured',
      command: 'tool --init=<report-dir>/init.gradle',
    });
    expect(files).toEqual({ 'lcov.info': lcov });
  });

  it('reads reports the tool leaves in the worktree, then removes what the run added', async () => {
    const command: CoverageCommand = {
      id: 'tool',
      applies: async () => true,
      commands: () => [{ command: 'tool', args: [] }],
      reports: ['**/target/site/jacoco.xml', 'written/lcov.info'],
    };
    const { root, result, files } = await measured(command, async ({ cwd }) => {
      await writeFiles(cwd, {
        'app/target/site/jacoco.xml': '<report/>',
        'written/lcov.info': lcov,
        'src/a.ts': 'changed by the run\n',
      });
      return ok;
    });
    expect(result.status).toBe('measured');
    expect(files).toEqual({
      'app/target/site/jacoco.xml': '<report/>',
      'written/lcov.info': lcov,
    });
    await expect(readFile(join(root, 'written/lcov.info'), 'utf8')).rejects.toThrow();
    expect(await readFile(join(root, 'src/a.ts'), 'utf8')).toBe('a\n');
  });

  it('keeps the changes made before the run', async () => {
    const { root } = await repositoryWithRemote({ 'src/a.ts': 'a\n' });
    await writeFiles(root, { 'src/a.test.ts': 'test\n', 'src/a.ts': 'agent\n' });
    const command: CoverageCommand = {
      id: 'tool',
      applies: async () => true,
      commands: () => [{ command: 'tool', args: [] }],
    };
    await measureWith(
      root,
      { command, facts },
      context(async () => ok),
    );
    expect(await readFile(join(root, 'src/a.test.ts'), 'utf8')).toBe('test\n');
    expect(await readFile(join(root, 'src/a.ts'), 'utf8')).toBe('agent\n');
  });

  it.each([
    ['a missing repository script', './mvnw', true, './mvnw is not installed'],
    ['a missing command', 'mvn', false, 'mvn is not installed'],
  ])('is unavailable with %s', async (_, executable, installed, reason) => {
    const { root } = await repositoryWithRemote({ 'pom.xml': '' });
    const command: CoverageCommand = {
      id: 'maven',
      applies: async () => true,
      commands: () => [{ command: executable, args: ['test'] }],
    };
    const result = await measureWith(
      root,
      { command, facts },
      context(async () => ok, installed),
    );
    expect(result).toEqual({ status: 'unavailable', reason });
  });
});
