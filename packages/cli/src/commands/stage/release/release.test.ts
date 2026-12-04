import { readReleaseMarker, releaseMarker } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import type { Forge } from '@tolva/forge';
import { releaseCommand } from './index.ts';

const noAgents = () => {
  throw new Error('no agent');
};

async function releasedRepository() {
  const repo = await repositoryWithRemote({
    'package.json': '{\n  "name": "pkg",\n  "version": "1.0.0"\n}\n',
    '.tolva/config.yml': 'release:\n  changes: 1\n',
  });
  repo.git('-c', 'tag.gpgSign=false', 'tag', 'v1.0.0');
  await writeFiles(repo.root, { 'src/export.ts': 'export {};\n' });
  repo.git('add', '.');
  repo.git('commit', '-qm', 'feat: export to CSV');
  repo.git('push', '-q', '--tags', 'origin', 'main');
  return { ...repo, merged: repo.git('rev-parse', 'HEAD') };
}

/** A released repository whose release candidate for 1.1.0 merged, its tag not yet pushed. */
async function mergedCandidate() {
  const repo = await releasedRepository();
  await writeFiles(repo.root, {
    'CHANGELOG.md': '# Changelog\n\n## 1.1.0 (2026-12-03)\n\n- Export\n',
  });
  repo.git('add', '.');
  repo.git('commit', '-qm', 'chore(release): v1.1.0');
  repo.git('push', '-q', 'origin', 'main');
  const commit = repo.git('rev-parse', 'HEAD');
  const body = `Release\n\n${releaseMarker({ version: '1.1.0', since: 'v1.0.0' })}`;
  const candidate = pull(8, commit, { headRef: 'tolva/release/next', headRepo: 'o/r', body });
  return { ...repo, commit, candidate };
}

async function runRelease(root: string, forge: Forge, args: string[] = []) {
  const io = fakeIo({}, { cwd: root });
  const command = releaseCommand(async () => forge, noAgents as never);
  const code = await run(['stage:release', '--json', ...args], [command] as never, io);
  return { code, envelope: JSON.parse(io.out.join('\n') || '{}'), errors: io.err.join('\n') };
}

const pull = (number: number, mergeCommit: string, extra = {}) => ({
  ...{ number, headRef: `feature/${number}`, body: 'Exports rows.', merged: true },
  ...{ closedAt: '2026-12-01T00:00:00Z', mergeCommit, title: 'feat: export to CSV' },
  ...extra,
});

describe('stage:release', () => {
  it('proposes the next version with its notes, changelog, and manifests', async () => {
    const { root, git, merged } = await releasedRepository();
    const forge = fakeForge({ closedPullRequests: vi.fn(async () => [pull(7, merged)]) });
    const { code, envelope } = await runRelease(root, forge);
    expect([code, envelope.result.outcome, envelope.result.version]).toEqual([
      0,
      'opened',
      '1.1.0',
    ]);
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body ?? '';
    expect(readReleaseMarker(body)).toEqual({ version: '1.1.0', since: 'v1.0.0' });
    expect(body).toContain('<!-- tolva:work-type release -->');
    expect(body).toContain('- feat: export to CSV ([#7](https://github.com/o/r/pull/7))');
    expect(git('show', 'origin/tolva/release/next:package.json')).toContain('"version": "1.1.0"');
    expect(git('show', 'origin/tolva/release/next:CHANGELOG.md')).toMatch(
      /^# Changelog\n\n## 1\.1\.0 \(/,
    );
  });

  it('takes the owner’s version and plans it on --dry-run', async () => {
    const { root, merged } = await releasedRepository();
    const forge = fakeForge({ closedPullRequests: vi.fn(async () => [pull(7, merged)]) });
    const { envelope } = await runRelease(root, forge, ['--version', '2.0.0', '--dry-run']);
    expect(envelope.result).toMatchObject({ outcome: 'planned', version: '2.0.0' });
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('waits while a candidate is open or the default branch is red', async () => {
    const { root } = await releasedRepository();
    const open = [
      { number: 4, headSha: 'a', headRef: 'tolva/release/next', headRepo: 'o/r', draft: false },
    ];
    const busy = await runRelease(root, fakeForge({ openPullRequests: vi.fn(async () => open) }));
    expect(busy.envelope.result).toMatchObject({
      outcome: 'idle',
      detail: 'release candidate #4 is open',
    });
    const failing = [{ name: 'ci', conclusion: 'failure' as const }];
    const red = await runRelease(root, fakeForge({ checks: vi.fn(async () => failing) }));
    expect(red.envelope.result).toMatchObject({
      outcome: 'waiting',
      detail: 'the default branch is red',
    });
  });

  it('tags a merged candidate and publishes its release with the changelog’s notes', async () => {
    const { root, commit, candidate } = await mergedCandidate();
    const createRelease = vi.fn(async () => 'https://github.com/o/r/releases/tag/v1.1.0');
    const forge = fakeForge({ closedPullRequests: vi.fn(async () => [candidate]), createRelease });
    const { envelope } = await runRelease(root, forge);
    expect(envelope.result).toMatchObject({ outcome: 'published', version: '1.1.0' });
    expect(createRelease.mock.calls[0]).toMatchObject([
      {
        ...{ tag: 'v1.1.0', sha: commit, title: 'v1.1.0' },
        body: expect.stringContaining('- Export'),
      },
    ]);
  });

  it('takes no fork pull request named like the release branch for a candidate', async () => {
    const { root, git, merged } = await releasedRepository();
    const fork = { headRef: 'tolva/release/next', headRepo: 'fork/r' };
    const open = [{ number: 4, headSha: 'a', draft: false, ...fork }];
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => open),
      closedPullRequests: vi.fn(async () => [pull(7, merged)]),
    });
    expect((await runRelease(root, forge)).envelope.result.outcome).toBe('opened');
    const commit = git('rev-parse', 'HEAD');
    const body = `Release\n\n${releaseMarker({ version: '1.1.0', since: 'v1.0.0' })}`;
    const spoofed = pull(8, commit, { ...fork, body });
    const createRelease = vi.fn(async () => 'https://github.com/o/r/releases/tag/v1.1.0');
    const tagger = fakeForge({ closedPullRequests: vi.fn(async () => [spoofed]), createRelease });
    expect((await runRelease(root, tagger)).envelope.result.outcome).not.toBe('published');
    expect(createRelease).not.toHaveBeenCalled();
  });

  it('refuses a version that is not semver', async () => {
    const { root } = await releasedRepository();
    const { code, errors } = await runRelease(root, fakeForge(), ['--version', 'v2']);
    expect([code === 0, errors]).toEqual([false, expect.stringContaining('--version must be')]);
  });

  it('plans the tag and release of a merged candidate on --dry-run', async () => {
    const { root, candidate } = await mergedCandidate();
    const createRelease = vi.fn(async () => 'https://github.com/o/r/releases/tag/v1.1.0');
    const forge = fakeForge({ closedPullRequests: vi.fn(async () => [candidate]), createRelease });
    const { envelope } = await runRelease(root, forge, ['--dry-run']);
    expect(envelope.result).toMatchObject({
      outcome: 'planned',
      detail: 'would tag v1.1.0 and publish its release',
      version: '1.1.0',
    });
    expect(createRelease).not.toHaveBeenCalled();
  });

  it('neither publishes nor proposes while the repository is held', async () => {
    const hold = vi.fn(async () => 9);
    const { root: merged, candidate } = await mergedCandidate();
    const tagger = fakeForge({ closedPullRequests: vi.fn(async () => [candidate]), hold });
    const publishing = await runRelease(merged, tagger);
    expect(publishing.envelope.result).toMatchObject({
      outcome: 'held',
      detail: 'held by #9 (tolva:hold)',
    });
    expect(tagger.createRelease).not.toHaveBeenCalled();
    const { root, merged: commit } = await releasedRepository();
    const proposer = fakeForge({ closedPullRequests: vi.fn(async () => [pull(7, commit)]), hold });
    const proposing = await runRelease(root, proposer);
    console.log(JSON.stringify(proposing));
    expect(proposing.envelope.result).toMatchObject({
      outcome: 'held',
      detail: 'held by #9 (tolva:hold)',
    });
  });

  it('is idle when nothing merged since the last release', async () => {
    const { root, git } = await repositoryWithRemote({ 'package.json': '{"version":"1.0.0"}\n' });
    git('-c', 'tag.gpgSign=false', 'tag', 'v1.0.0');
    git('push', '-q', '--tags', 'origin', 'main');
    const { envelope } = await runRelease(root, fakeForge());
    expect(envelope.result).toMatchObject({
      outcome: 'idle',
      detail: 'nothing merged since v1.0.0',
    });
  });

  it('refuses to guess the next version after a tag that is not semver', async () => {
    const { root, git } = await releasedRepository();
    git('-c', 'tag.gpgSign=false', 'tag', 'v2');
    git('push', '-q', '--tags', 'origin', 'main');
    await writeFiles(root, { 'src/more.ts': 'export {};\n' });
    git('add', '.');
    git('commit', '-qm', 'feat: more');
    git('push', '-q', 'origin', 'main');
    const { envelope } = await runRelease(root, fakeForge());
    expect(envelope.result).toMatchObject({
      outcome: 'refused',
      detail: 'the last release v2 is not a semver version; pass --version',
    });
  });

  it('reports a release the forge failed to create as stale', async () => {
    const createRelease = vi.fn(async () => {
      throw new Error('forge said no');
    });
    const { root, candidate } = await mergedCandidate();
    const forge = fakeForge({ closedPullRequests: vi.fn(async () => [candidate]), createRelease });
    const { envelope } = await runRelease(root, forge);
    expect(envelope.result).toMatchObject({ outcome: 'stale', detail: 'forge said no' });
  });

  it('holds the writes when a hold lands after the run started', async () => {
    const lateHold = () => vi.fn().mockResolvedValueOnce(undefined).mockResolvedValue(9);
    const { root: merged, candidate } = await mergedCandidate();
    const tagger = fakeForge({
      closedPullRequests: vi.fn(async () => [candidate]),
      hold: lateHold(),
    });
    const publishing = await runRelease(merged, tagger);
    expect(publishing.envelope.result).toMatchObject({
      outcome: 'held',
      detail: 'held by #9 (tolva:hold)',
    });
    const { root, merged: commit } = await releasedRepository();
    const proposer = fakeForge({
      closedPullRequests: vi.fn(async () => [pull(7, commit)]),
      hold: lateHold(),
    });
    const proposing = await runRelease(root, proposer);
    expect(proposing.envelope.result).toMatchObject({
      outcome: 'held',
      detail: 'held by #9 (tolva:hold)',
    });
    expect(proposer.createPullRequest).not.toHaveBeenCalled();
  });
});
