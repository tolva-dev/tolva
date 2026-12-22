import { revisionOf, type RunEvent, type Write, type WriteKind, type WriteOf } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../forge/forge.fixtures.ts';
import { eventRecorder, memoryReader } from '../history/events.ts';
import { createWriter, throwFailure, type WriterOptions } from './writer.ts';

const head = 'h'.repeat(40);
const source = { command: 'stage:test' };

function write<K extends WriteKind>(
  kind: K,
  payload: WriteOf<K>['payload'],
  overrides: Partial<Write> = {},
): Write {
  const subject = { kind: 'pull' as const, number: 5 };
  return { kind, subject, payload, expected: { head }, as: 'tolva', source, ...overrides } as Write;
}

const label = write('label', { add: ['tolva:needs-human'], remove: [] });
const comment = write('summary-comment', { marker: 'land', body: 'cannot land' });
const merge = write('merge', { sha: head, title: 'Merge' });

function writer(forge: Forge, options: Partial<WriterOptions> = {}) {
  const events: RunEvent[] = [];
  const push = vi.fn(async () => ({ pushed: true as const }));
  const recorder = eventRecorder((event) => events.push(event));
  const forges = { tolva: forge };
  const made = createWriter({ forges, dryRun: false, events: recorder, push, ...options });
  return { writer: made, events, push };
}

const pullAt = (sha: string, labels: string[] = []) =>
  vi.fn(async () => pullDetails({ headSha: sha, labels }));

describe('createWriter', () => {
  it('performs a batch in order, re-reading the subject once, with one event per write', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head) });
    const { writer: w, events } = writer(forge);
    const records = await w.write([label, comment]);
    expect(records.map((record) => record.outcome)).toEqual(['applied', 'applied']);
    expect(forge.pullRequest).toHaveBeenCalledTimes(1);
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human'], 'pull');
    expect(forge.upsertComment).toHaveBeenCalledWith(
      5,
      '<!-- tolva:land -->',
      'cannot land\n\n<!-- tolva:own -->',
      'pull',
    );
    expect(events.map((event) => [event.kind, event.payload])).toMatchObject([
      ['write', { kind: 'label', outcome: 'applied', observed: { head } }],
      ['write', { kind: 'summary-comment', outcome: 'applied' }],
    ]);
  });

  it('drops a write whose head moved and stops the batch there', async () => {
    const forge = fakeForge({ pullRequest: pullAt('m'.repeat(40)) });
    const { writer: w, events } = writer(forge);
    const records = await w.write([label, comment]);
    expect(records).toMatchObject([{ outcome: 'stale', reason: 'head moved to mmmmmmm' }]);
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(forge.upsertComment).not.toHaveBeenCalled();
    expect(events).toHaveLength(1);
  });

  it('holds writes that change code while tolva:hold is open, and lets reports through', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head), hold: vi.fn(async () => 12) });
    const { writer: w } = writer(forge);
    expect(await w.write([merge])).toMatchObject([
      { outcome: 'held', reason: 'held by #12 (tolva:hold)' },
    ]);
    expect(forge.merge).not.toHaveBeenCalled();
    expect(await w.write([label])).toMatchObject([{ outcome: 'applied' }]);
  });

  it('skips only the forge call on a dry run', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head) });
    const { writer: w } = writer(forge, { dryRun: true });
    expect(await w.write([label, merge])).toMatchObject([
      { outcome: 'dry-run', observed: { head } },
      { outcome: 'dry-run' },
    ]);
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(forge.merge).not.toHaveBeenCalled();
  });

  it('leaves a label that is already there unchanged', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head, ['tolva:needs-human']) });
    expect(await writer(forge).writer.write([label])).toMatchObject([{ outcome: 'unchanged' }]);
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it.each<[string, Write, Partial<WriterOptions['forges']>]>([
    ['a person writing anything but an answer', { ...label, as: 'person' }, {}],
    ['an answer as tolva', write('answer', { body: '/tolva accept' }, { expected: {} }), {}],
    ['a write expecting nothing', { ...label, expected: {} }, {}],
  ])('refuses %s', async (_, refused) => {
    const forge = fakeForge();
    const { writer: w } = writer(forge, { forges: { tolva: forge, person: forge } });
    expect(await w.write([refused])).toMatchObject([{ outcome: 'refused' }]);
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(forge.comment).not.toHaveBeenCalled();
  });

  it('refuses an answer when the person credential is an app', async () => {
    const app = fakeForge({
      identity: { kind: 'app', slug: 'tolva', installationId: 1, bot: { name: 'b', email: 'e' } },
    });
    const answer = write('answer', { body: '/tolva accept' }, { expected: {}, as: 'person' });
    const records = await writer(app, { forges: { person: app } }).writer.write([answer]);
    expect(records).toMatchObject([{ outcome: 'refused', identity: 'app:tolva' }]);
  });

  it('reports a declined merge as failed, and keeps a thrown error for the caller', async () => {
    const declined = fakeForge({
      pullRequest: pullAt(head),
      merge: vi.fn(async () => ({ merged: false, message: 'Head branch was modified' })),
    });
    const [record] = await writer(declined).writer.write([merge]);
    expect(record).toMatchObject({ outcome: 'failed', reason: 'Head branch was modified' });
    expect(() => throwFailure(record ? [record] : [])).not.toThrow();
    const broken = fakeForge({
      pullRequest: pullAt(head),
      addLabels: vi.fn(async () => Promise.reject(new Error('502'))),
    });
    const records = await writer(broken).writer.write([label, comment]);
    expect(records).toMatchObject([{ outcome: 'failed', reason: '502' }]);
    expect(() => throwFailure(records)).toThrow('502');
  });

  it('pushes with a lease on the expected ref and treats a rejected lease as stale', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head) });
    const push = write(
      'push',
      { branch: 'feature', commit: 'c'.repeat(40) },
      { expected: { head, ref: head } },
    );
    const rejecting = vi.fn(async () => ({ pushed: false as const, reason: 'feature moved' }));
    const { writer: w } = writer(forge, { push: rejecting });
    expect(await w.write([push])).toMatchObject([{ outcome: 'stale', reason: 'feature moved' }]);
    expect(rejecting).toHaveBeenCalledWith({
      branch: 'feature',
      commit: 'c'.repeat(40),
      lease: head,
    });
  });

  it('pushes to the forge push target, as the identity of its API writes', async () => {
    const target = { url: 'https://forge.test/o/r.git', username: 'bot', password: 'token' };
    const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
    const push = write('push', { branch: 'b', commit: 'c1' }, { expected: { ref: null } });
    const { writer: w, push: pusher, events } = writer(forge);
    expect(await w.write([push])).toMatchObject([{ outcome: 'applied', ref: 'c1' }]);
    expect(pusher).toHaveBeenCalledWith({ branch: 'b', commit: 'c1', lease: null, target });
    expect(JSON.stringify(events)).not.toContain('token');
  });

  it('asks the forge not to start CI only for a push that skips it, with its own options', async () => {
    const target = { url: 'u', username: 'bot', password: 't', skipCiOptions: ['ci.skip'] };
    const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
    const quiet = write(
      'push',
      { branch: 'h', commit: 'c1', skipCi: true },
      { expected: { ref: 'a' } },
    );
    const loud = write('push', { branch: 'b', commit: 'c2' }, { expected: { ref: 'a' } });
    const { writer: w, push: pusher } = writer(forge);
    await w.write([quiet, loud]);
    const calls = pusher.mock.calls as unknown as [{ options?: string[] }][];
    expect(calls.map(([request]) => request.options)).toEqual([['ci.skip'], undefined]);
  });

  it('opens a pull request from a branch, or updates the body of the one already open', async () => {
    const opened = write(
      'pull-open',
      { branch: 'b', base: 'main', title: 'T', body: 'B' },
      { subject: { kind: 'repository' }, expected: {} },
    );
    const fresh = fakeForge();
    expect(await writer(fresh).writer.write([opened])).toMatchObject([
      { outcome: 'applied', number: 3, ref: 'https://github.com/o/r/pull/3' },
    ]);
    expect(fresh.createPullRequest).toHaveBeenCalledWith(
      expect.objectContaining({ head: 'b', base: 'main', title: 'T' }),
    );
    const existing = { number: 8, url: 'pull/8' };
    const open = fakeForge({ findOpenPullRequest: vi.fn(async () => existing) });
    expect(await writer(open).writer.write([opened])).toMatchObject([{ number: 8, ref: 'pull/8' }]);
    expect(open.updateBody).toHaveBeenCalledWith(8, expect.stringContaining('B'));
    expect(open.createPullRequest).not.toHaveBeenCalled();
  });

  it('rewrites only the decision marker of a re-read issue body', async () => {
    const body = 'Q\n\n<!-- tolva:decision since=s asked=a -->\n\n<!-- tolva:own -->';
    const issue = vi.fn(async (number: number) => ({ ...(await fakeForge().issue(number)), body }));
    const forge = fakeForge({ issue });
    const update = write(
      'issue-update',
      { fingerprint: 'd', labels: [], decision: { since: 's', asked: 'a', resolved: 'x' } },
      { subject: { kind: 'issue', number: 4 }, expected: { revision: revisionOf(body) } },
    );
    expect(await writer(forge).writer.write([update])).toMatchObject([{ outcome: 'applied' }]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, {
      body: body.replace('asked=a', 'asked=a resolved=x'),
    });
  });

  it('replaces only the running summary of a re-read idea body', async () => {
    const body = 'Export <!-- a note --> orders.';
    const issue = vi.fn(async (number: number) => ({ ...(await fakeForge().issue(number)), body }));
    const forge = fakeForge({ issue });
    const summary = write(
      'discussion-summary',
      { body: 'Asked <!-- tolva:own -->', round: 1 },
      { subject: { kind: 'issue', number: 4 }, expected: { revision: revisionOf(body) } },
    );
    expect(await writer(forge).writer.write([summary])).toMatchObject([{ outcome: 'applied' }]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, {
      body: `<!-- tolva:discussion round=1 -->\nAsked\n<!-- tolva:discussion-end -->\n\n${body}`,
    });
    const edited = write(
      'discussion-summary',
      { body: 'Asked', round: 1 },
      { subject: { kind: 'issue', number: 4 }, expected: { revision: revisionOf('older') } },
    );
    expect(await writer(forge).writer.write([edited])).toMatchObject([{ outcome: 'stale' }]);
  });

  it('limits a second comment on the same head and source, and records it as limited', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head) });
    const { writer: w, events } = writer(forge);
    const once = write('comment', { body: 'rebase please', head });
    expect(await w.write([once])).toMatchObject([{ outcome: 'applied' }]);
    expect(await w.write([once, label])).toMatchObject([
      { outcome: 'limited', reason: 'comment limit of 1 per subject, head, and source reached' },
    ]);
    expect(forge.comment).toHaveBeenCalledTimes(1);
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(events.map((event) => event.payload)).toMatchObject([
      { kind: 'comment', outcome: 'applied' },
      { kind: 'comment', outcome: 'limited' },
    ]);
  });

  it('counts earlier runs through the run log it reads', async () => {
    const forge = fakeForge({ pullRequest: pullAt(head) });
    const earlier = writer(forge);
    const once = write('comment', { body: 'rebase please', head });
    await earlier.writer.write([once]);
    const recorder = eventRecorder(undefined, 'NEXT', undefined, memoryReader(earlier.events));
    const later = createWriter({
      forges: { tolva: forge },
      dryRun: false,
      events: recorder,
      push: vi.fn(),
    });
    expect(await later.write([once])).toMatchObject([{ outcome: 'limited' }]);
    const raised = createWriter({
      forges: { tolva: forge },
      dryRun: false,
      events: recorder,
      push: vi.fn(),
      limits: { 'issue-create': 1, 'decision-issue': 1, comment: 2 },
    });
    expect(await raised.write([once])).toMatchObject([{ outcome: 'applied' }]);
  });
});
