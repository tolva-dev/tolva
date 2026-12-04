import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { gitIn, repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import {
  appendHistory,
  fetchHistory,
  historyBranch,
  readHistory,
} from '../../../runtime/history/history-store.ts';
import { recordAndPush } from './push.ts';

const entry = (commit: string, x = 1) => ({ commit, recordedAt: 'now', values: { x } });

async function otherRecorderPushed(remote: string, root: string, commit: string) {
  const other = join(root, '..', `other-${commit}`);
  execFileSync('git', ['clone', '-q', remote, other], { stdio: 'ignore' });
  await fetchHistory(other);
  await appendHistory(other, entry(commit, 2));
  gitIn(other)('push', '-q', 'origin', historyBranch);
}

describe('recordAndPush', () => {
  it('re-appends onto a history branch another recorder pushed meanwhile', async () => {
    const { root, remote } = await repositoryWithRemote({ 'a.txt': 'a' });
    await otherRecorderPushed(remote, root, 'ci');
    const context = { cwd: root, dryRun: false, events: eventRecorder(undefined), env: {} };
    const effects = await recordAndPush(context as never, fakeForge(), entry('daemon'));
    expect(effects.map((effect) => [effect.kind, effect.applied])).toEqual([
      ['record-history', true],
      ['push', true],
    ]);
    await fetchHistory(root);
    expect((await readHistory(root)).map((each) => each.commit)).toEqual(['ci', 'daemon']);
  });

  it('pushes nothing when another recorder recorded the same commit meanwhile', async () => {
    const { root, remote } = await repositoryWithRemote({ 'a.txt': 'a' });
    await otherRecorderPushed(remote, root, 'same');
    const context = { cwd: root, dryRun: false, events: eventRecorder(undefined), env: {} };
    expect(await recordAndPush(context as never, fakeForge(), entry('same'))).toEqual([]);
  });
});

describe('appendHistory', () => {
  it('refuses to move a local history branch another append moved meanwhile', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a' });
    const appended = await Promise.allSettled([
      appendHistory(root, entry('a')),
      appendHistory(root, entry('b')),
    ]);
    expect(appended.map((each) => each.status).toSorted()).toEqual(['fulfilled', 'rejected']);
    expect(await readHistory(root)).toHaveLength(1);
  });
});
