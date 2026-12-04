import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { memoryFs } from './check.fixtures.ts';
import { githubActions, githubActionsPlugin } from './index.ts';

async function tempFile(name: string, content: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'tolva-actions-'));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, name);
  await writeFile(path, content);
  return path;
}

describe('github-actions provider', () => {
  it('detects workflows', async () => {
    expect(await githubActions.detect(memoryFs({ '.github/workflows/ci.yaml': '' }))).toBe(true);
    expect(await githubActions.detect(memoryFs({ '.circleci/config.yml': '' }))).toBe(false);
  });

  it('reads the pull request from the event payload', async () => {
    const pull = await tempFile('event.json', JSON.stringify({ pull_request: { number: 7 } }));
    const push = await tempFile('push.json', JSON.stringify({ ref: 'refs/heads/main' }));
    expect(await githubActions.event?.({ GITHUB_EVENT_PATH: pull })).toEqual({ pull: 7 });
    expect(await githubActions.event?.({ GITHUB_EVENT_PATH: push })).toEqual({});
    expect(await githubActions.event?.({})).toBeUndefined();
  });

  it('appends to the job summary only inside Actions', async () => {
    const path = await tempFile('summary.md', '# before\n');
    await githubActions.summary?.({ GITHUB_STEP_SUMMARY: path }, 'report');
    await githubActions.summary?.({}, 'ignored');
    expect(await readFile(path, 'utf8')).toBe('# before\nreport\n');
  });

  it('is a plugin with the provider and the workflow modules', () => {
    expect(githubActionsPlugin.ci).toEqual([githubActions]);
    expect(githubActionsPlugin.modules?.map((module) => module.id)).toEqual([
      'actions',
      'ci',
      'workflows',
    ]);
    expect(githubActions.workflow?.path).toBe('.github/workflows/tolva.yml');
  });
});
