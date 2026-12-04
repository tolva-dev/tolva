import { releaseMarker, type RunEvent } from '@tolva/core';
import type { ProcessInput } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../../runtime/cli/run.ts';
import { builtinModules } from '../../../../runtime/builtins/index.ts';
import { fakeForge } from '../../../../runtime/forge/forge.fixtures.ts';
import { noAgents, payloadsOf, pullRequest } from '../runtime/runtime.fixtures.ts';
import { verifyCommand } from '../index.ts';
import { candidateOf, releaseBase } from './candidate.ts';
import { packSmokes } from './pack.ts';

const change = { 'CHANGELOG.md': '# Changelog\n' };
const marker = releaseMarker({ version: '1.1.0', since: 'v1.0.0' });

describe('candidateOf', () => {
  const next = { headRef: 'tolva/release/next', body: marker };

  it('reads the marker only on tolva’s release branch', () => {
    expect(candidateOf({ ...next, headRepo: 'o/r' }, 'o/r')).toEqual({
      version: '1.1.0',
      since: 'v1.0.0',
    });
    const other = { headRef: 'someone/release', body: marker, headRepo: 'o/r' };
    expect(candidateOf(other, 'o/r')).toBeUndefined();
  });

  it.each([['fork/r'], [''], [undefined]])(
    'reads no marker from a release branch whose head repository is %s',
    (headRepo) => {
      expect(candidateOf({ ...next, headRepo }, 'o/r')).toBeUndefined();
    },
  );
});

describe('releaseBase', () => {
  it('is the tag’s commit, else the merge base', async () => {
    const repo = await pullRequest({ 'package.json': '{}\n' }, change);
    const tagged = repo.git('rev-parse', 'main');
    repo.git('-c', 'tag.gpgSign=false', 'tag', 'v1.0.0', 'main');
    repo.git('push', '-q', 'origin', 'v1.0.0');
    repo.git('tag', '-d', 'v1.0.0');
    const since = { version: '1.1.0', since: 'v1.0.0' };
    expect(await releaseBase(repo.root, since, 'merge-base')).toEqual({
      commit: tagged,
      tagMissing: false,
    });
    expect(await releaseBase(repo.root, { version: '1.1.0', since: 'v0.9.0' }, 'mb')).toEqual({
      commit: 'mb',
      tagMissing: true,
    });
    expect(await releaseBase(repo.root, undefined, 'mb')).toEqual({
      commit: 'mb',
      tagMissing: false,
    });
  });
});

describe('stage:verify on a release candidate', () => {
  it('compares with the last release tag and asks the owner to approve the release', async () => {
    const repo = await pullRequest({ 'package.json': '{"name":"a","version":"1.0.0"}\n' }, change);
    repo.git('-c', 'tag.gpgSign=false', 'tag', 'v1.0.0', 'main');
    repo.git('push', '-q', 'origin', 'v1.0.0');
    const events: RunEvent[] = [];
    const io = fakeIo(
      {},
      { cwd: repo.root, env: { PATH: process.env.PATH }, events: (e) => events.push(e) },
    );
    const forge = candidateForge(repo.head);
    const code = await run(
      ['verify', '5'],
      [verifyCommand(builtinModules, async () => forge, noAgents)] as never,
      io,
    );
    const out = io.out.join('\n');
    expect(code).toBe(3);
    expect(out).toContain('Release candidate **1.1.0**, compared with `v1.0.0`');
    expect(out).toContain("Release 1.1.0 (since v1.0.0) needs the owner's approval");
    expect(payloadsOf(events, 'decision/asked')).toMatchObject([{ topic: 'release' }]);
    expect(payloadsOf(events, 'release/verified')).toEqual([
      { version: '1.1.0', since: 'v1.0.0', pack: [] },
    ]);
    expect(payloadsOf(events, 'work/classified')).toMatchObject([
      { workType: 'release', source: 'plan' },
    ]);
  });
});

describe('stage:verify on a release candidate whose last tag is missing', () => {
  it('says it compared with the merge base and asks for a decision', async () => {
    const repo = await pullRequest({ 'package.json': '{"name":"a","version":"1.0.0"}\n' }, change);
    const events: RunEvent[] = [];
    const io = fakeIo(
      {},
      { cwd: repo.root, env: { PATH: process.env.PATH }, events: (e) => events.push(e) },
    );
    const code = await run(
      ['verify', '5'],
      [verifyCommand(builtinModules, async () => candidateForge(repo.head), noAgents)] as never,
      io,
    );
    const out = io.out.join('\n');
    expect(code).toBe(3);
    expect(out).toContain(
      'compared with the merge base: the last release tag `v1.0.0` could not be resolved',
    );
    expect(payloadsOf(events, 'finding')).toContainEqual(
      expect.objectContaining({
        finding: expect.objectContaining({ kind: 'release/tag-missing' }),
      }),
    );
  });
});

const javascript = {
  id: 'js',
  release: {
    pack: [
      {
        id: 'npm-pack',
        applies: async (_: unknown, fs: { read(path: string): Promise<string | undefined> }) =>
          (await fs.read('package.json')) !== undefined,
        steps: async (directory: string) => [
          { cwd: 'root' as const, command: 'npm', args: ['pack', '--pack-destination', directory] },
          { cwd: 'scratch' as const, command: 'npm', args: ['install', './a-1.1.0.tgz'] },
          { cwd: 'scratch' as const, command: 'node', args: ['-e', 'require("a")'] },
        ],
      },
    ],
  },
};

describe('packSmokes', () => {
  const manifest = '{"name":"a","version":"1.1.0","main":"index.js"}\n';

  it('packs, installs, and loads the package, and names the step that failed', async () => {
    const repo = await pullRequest({ 'package.json': manifest, 'index.js': '' }, change);
    const calls: ProcessInput[] = [];
    const fail = vi.fn(async (input: ProcessInput) => {
      calls.push(input);
      const failed = input.command === 'node';
      return {
        stdout: '',
        stderr: failed ? 'Cannot find module' : '',
        exitCode: failed ? 1 : 0,
        timedOut: false,
      };
    });
    const [outcome] = await packSmokes(context(repo.root, true), repo.head, [javascript], fail);
    expect(calls.map((call) => call.command)).toEqual(['npm', 'npm', 'node']);
    expect(outcome).toMatchObject({ id: 'npm-pack', status: 'fail' });
    expect(outcome?.reason).toContain('exited with 1: Cannot find module');
  });

  it('runs nothing where pull request code may not run', async () => {
    const repo = await pullRequest({ 'package.json': manifest }, change);
    const runner = vi.fn();
    const outcomes = await packSmokes(context(repo.root, false), repo.head, [javascript], runner);
    expect(outcomes).toMatchObject([{ id: 'npm-pack', status: 'skipped' }]);
    expect(runner).not.toHaveBeenCalled();
  });
});

function context(cwd: string, ci: boolean) {
  const system = { commandExists: () => true };
  return { cwd, values: { ci }, config: {}, env: { PATH: process.env.PATH }, system } as never;
}

function candidateForge(head: string) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      ...{ number: 5, url: 'u', title: 'chore(release): v1.1.0', author: 'tolva', headSha: head },
      body: `notes\n\n<!-- tolva:work-type release -->\n\n${marker}`,
      ...{
        headRef: 'tolva/release/next',
        headRepo: 'o/r',
        baseRef: 'main',
        baseSha: 'b'.repeat(40),
      },
      ...{ draft: false, labels: [], mergeability: 'clean' as const },
    })),
    checks: vi.fn(async () => [{ name: 'ci', conclusion: 'success' as const }]),
  });
}
