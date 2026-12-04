import {
  decisionFingerprint,
  fingerprintMarker,
  type DecisionComment,
  type RunEvent,
} from '@tolva/core';
import type { Forge, IssueDetails } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { decideCommand } from './index.ts';
import { openDecision } from './subject.ts';

const pushed = '2026-11-30T10:00:00Z';
const later = '2026-11-30T11:00:00Z';

describe('stage:decide', () => {
  it('posts the answer on a pull request and prints the resolution it came to', async () => {
    const forge = pullForge([{ author: 'owner', body: '/tolva reject too big', createdAt: later }]);
    const { code, envelope, events } = await decide(forge, '5', 'reject', 'too', 'big');
    expect(code).toBe(0);
    expect(events.map((event) => [event.kind, event.payload])).toMatchObject([
      ['write', { kind: 'answer', as: 'person', outcome: 'applied', ref: postedUrl }],
      ['decision/answered', { topic: 'verdict', verb: 'reject', author: 'owner', valid: true }],
      ['decision/resolved', { state: 'answered', chosen: ['reject'], by: 'person' }],
    ]);
    expect(forge.comment).toHaveBeenCalledWith(5, '/tolva reject too big', 'pull');
    expect(envelope.result).toMatchObject({
      topic: 'verdict',
      command: '/tolva reject too big',
      resolution: { state: 'answered', answers: [{ verb: 'reject', reason: 'too big' }] },
      outcome: { counted: true },
    });
    expect(envelope.effects).toEqual([
      { kind: 'answer', target: '#5', applied: true, ref: postedUrl },
    ]);
  });

  it('prints the counted answer and the chosen option', async () => {
    const forge = pullForge([{ author: 'owner', body: '/tolva accept fp ok', createdAt: later }]);
    const { out } = await decideText(forge, '5', 'accept', 'fp', 'ok');
    expect(out).toContain(`#5 verdict: posted \`/tolva accept fp ok\` (${postedUrl})`);
    expect(out).toContain('answer: counted, accept fp (ok) by @owner');
    expect(out).toContain('decision: answered: accept fp (ok) by @owner');
  });

  it('says why the answer was ignored', async () => {
    const comments = [{ author: 'guest', body: '/tolva accept fp', createdAt: later }];
    const forge = pullForge(comments, { canWrite: vi.fn(async () => false) });
    const { code, out } = await decideText(forge, '5', 'accept', 'fp');
    expect(code).toBe(1);
    expect(out).toContain('answer: ignored, the author has no write access to the repository');
    expect(out).toContain('decision: open');
  });

  it('waits when the answer is not read back yet', async () => {
    const { code, out } = await decideText(pullForge([]), '5', 'reject');
    expect(code).toBe(3);
    expect(out).toContain('answer: not read back yet');
  });

  it('prints the comment without posting on --dry-run', async () => {
    const forge = pullForge([]);
    const { code, out } = await decideText(forge, '5', 'accept', 'fp', '--dry-run');
    expect(code).toBe(0);
    expect(out).toContain('#5 verdict: would post `/tolva accept fp`');
    expect(forge.comment).not.toHaveBeenCalled();
  });

  it('refuses a verb the open decision does not take', async () => {
    const io = fakeIo();
    const forge = pullForge([]);
    expect(await run(['decide', '5', 'approve'], [decideCommand(async () => forge)], io)).toBe(2);
    expect(io.err.join('')).toContain('approve answers no verdict decision on #5; use');
    expect(forge.comment).not.toHaveBeenCalled();
  });

  it('answers the decision a decision issue asks, by its fingerprint', async () => {
    const decision = { topic: 'verdict', subject: { kind: 'issue' as const, number: 9 } };
    const body = `Accept?\n\n${fingerprintMarker(decisionFingerprint(decision))}`;
    const comments = [{ author: 'owner', body: '/tolva accept', createdAt: later }];
    const forge = issueForge({ body }, comments);
    const { code, envelope } = await decide(forge, '9', 'accept');
    expect(code).toBe(0);
    expect(envelope.result.resolution.state).toBe('answered');
  });

  it('answers a decision issue whose topic a plugin registered', async () => {
    const release = {
      id: 'acme:release',
      options: [{ verb: 'ship' }, { verb: 'hold', stops: true }],
      answeredBy: 'writers' as const,
      default: { verb: 'wait' },
    };
    const decision = { topic: release.id, subject: { kind: 'issue' as const, number: 9 } };
    const body = `Ship?\n\n${fingerprintMarker(decisionFingerprint(decision))}`;
    const comments = [{ author: 'owner', body: '/tolva ship', createdAt: later }];
    const forge = issueForge({ body }, comments);
    await expect(openDecision(forge, 9)).rejects.toThrow('asks no decision tolva knows');
    const open = await openDecision(forge, 9, [release]);
    expect(open.topic).toBe(release);
    expect((await open.read()).resolution.state).toBe('answered');
  });

  it('answers the idea decision on a triaged idea, counting from the triage comment', async () => {
    const labels = ['tolva:idea', 'tolva:triage:in-scope'];
    const comments = [
      { author: 'owner', body: '/tolva drop', createdAt: pushed },
      { author: 'tolva', body: 'Triage\n\n<!-- tolva:own -->', createdAt: pushed },
      { author: 'owner', body: '/tolva discuss', createdAt: later },
    ];
    const forge = issueForge({ labels }, comments);
    const { code, envelope } = await decide(forge, '9', 'discuss');
    expect(code).toBe(0);
    expect(forge.comment).toHaveBeenCalledWith(9, '/tolva discuss', 'issue');
    expect(envelope.result).toMatchObject({
      topic: 'idea',
      resolution: { state: 'answered', answers: [{ verb: 'discuss', by: 'owner' }] },
    });
  });

  it('answers the spec decision on an idea in discussion, bound to its spec revision', async () => {
    const labels = ['tolva:idea', 'tolva:triage:in-scope', 'tolva:discussing'];
    const body =
      '<!-- tolva:discussion round=1 spec=ab12 -->\nSummary\n<!-- tolva:discussion-end -->\n\nIdea';
    const comments = [
      { author: 'tolva', body: 'Round 1\n\n<!-- tolva:own -->', createdAt: pushed },
      { author: 'owner', body: '/tolva approve', createdAt: later },
    ];
    const forge = issueForge({ labels, body }, comments);
    const { code, envelope } = await decide(forge, '9', 'approve');
    expect(code).toBe(0);
    expect(forge.comment).toHaveBeenCalledWith(9, '/tolva approve', 'issue');
    expect(envelope.result).toMatchObject({
      topic: 'spec',
      resolution: { state: 'answered', answers: [{ verb: 'approve', by: 'owner' }] },
    });
  });

  it.each([
    [{ labels: ['tolva:idea'] }, 'idea #9 asks nothing now: it is not triaged'],
    [
      { labels: ['tolva:idea', 'tolva:triage:bug', 'tolva:discussing'] },
      'idea #9 asks nothing now',
    ],
    [{ body: 'no marker' }, 'issue #9 asks no decision tolva knows'],
    [{ state: 'closed' as const }, '#9 is closed; it asks nothing now'],
  ])('refuses an issue that asks nothing (%j)', async (issue, message) => {
    const io = fakeIo();
    const forge = issueForge(issue, []);
    expect(await run(['decide', '9', 'accept'], [decideCommand(async () => forge)], io)).toBe(2);
    expect(io.err.join('')).toContain(message);
  });

  it('refuses without the person credential', async () => {
    const io = fakeIo();
    const refuse = async () => Promise.reject(new Error('no personal GitHub token to answer with'));
    expect(await run(['decide', '5', 'reject'], [decideCommand(refuse)], io)).toBe(2);
    expect(io.err.join('')).toContain('no personal GitHub token to answer with');
  });

  it('needs a number and a verb', async () => {
    const io = fakeIo();
    expect(await run(['decide', '5'], [decideCommand(async () => fakeForge())], io)).toBe(2);
    expect(io.err.join('')).toContain('usage: tolva stage:decide');
  });
});

const postedUrl = 'https://github.com/o/r/pull/5#issuecomment-2';

function pullForge(comments: DecisionComment[], overrides: Partial<Forge> = {}) {
  return fakeForge({
    issue: vi.fn(async () => issueDetails({ number: 5, pull: true })),
    pullRequest: vi.fn(async () => pullDetails()),
    commitDate: vi.fn(async () => pushed),
    issueComments: vi.fn(async () => comments),
    canWrite: vi.fn(async () => true),
    ...overrides,
  });
}

function issueForge(issue: Partial<IssueDetails>, comments: DecisionComment[]) {
  return fakeForge({
    issue: vi.fn(async () => issueDetails({ number: 9, ...issue })),
    issueComments: vi.fn(async () => comments),
    canWrite: vi.fn(async () => true),
  });
}

function issueDetails(overrides: Partial<IssueDetails>): IssueDetails {
  const base = { number: 1, url: 'u', title: 't', body: '', labels: [], state: 'open' as const };
  return { ...base, pull: false, ...overrides };
}

async function decide(forge: Forge, ...argv: string[]) {
  const events: RunEvent[] = [];
  const io = fakeIo({}, { events: (event) => events.push(event) });
  const code = await run(['decide', '--json', ...argv], [decideCommand(async () => forge)], io);
  return { code, envelope: JSON.parse(io.out.join('\n')), events };
}

async function decideText(forge: Forge, ...argv: string[]) {
  const io = fakeIo();
  const code = await run(['decide', ...argv], [decideCommand(async () => forge)], io);
  return { code, out: io.out.join('\n') };
}
