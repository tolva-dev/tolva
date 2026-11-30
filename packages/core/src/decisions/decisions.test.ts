import { describe, expect, it } from 'vitest';
import {
  answersTo,
  decisionId,
  resolve,
  subjectText,
  usage,
  type Decision,
  type Topic,
} from './decisions.ts';
import { verdictDecision, verdictTopic } from './overrides.ts';

const pushed = '2026-11-30T10:00:00Z';
const comment = (body: string, createdAt = '2026-11-30T11:00:00Z', author = 'owner') => ({
  author,
  body,
  createdAt,
});
const decision = verdictDecision(5, 'h1', pushed);
const owners = new Set(['owner']);

describe('answersTo', () => {
  it('splits valid answers from ignored ones, with why', () => {
    const answers = answersTo(
      verdictTopic,
      decision,
      [
        comment('/tolva accept fp1 looks right'),
        comment('/tolva reject', '2026-11-30T09:00:00Z'),
        comment('/tolva accept', undefined, 'drive-by'),
        comment('/tolva approve'),
        comment('/tolva reject breaks the API'),
      ],
      owners,
    );
    expect(answers.valid).toEqual([
      {
        verb: 'accept',
        argument: 'fp1',
        reason: 'looks right',
        by: 'owner',
        at: '2026-11-30T11:00:00Z',
      },
      { verb: 'reject', reason: 'breaks the API', by: 'owner', at: '2026-11-30T11:00:00Z' },
    ]);
    expect(answers.ignored.map((each) => [each.verb, each.because])).toEqual([
      ['reject', 'before-version'],
      ['accept', 'no-authority'],
      ['approve', 'not-an-option'],
    ]);
  });

  it('counts nothing on a version whose time is unknown', () => {
    const unknown = verdictDecision(5, 'h1', undefined);
    expect(answersTo(verdictTopic, unknown, [comment('/tolva accept')], owners).valid).toEqual([]);
  });

  it('counts any time for a decision without a version', () => {
    const idea: Decision = { topic: 'verdict', subject: { kind: 'issue', number: 3 } };
    const answers = answersTo(
      verdictTopic,
      idea,
      [comment('/tolva accept', '2020-01-01T00:00:00Z')],
      owners,
    );
    expect(answers.valid).toHaveLength(1);
  });
});

describe('resolve', () => {
  const now = '2026-12-01T00:00:00Z';
  const accept = { verb: 'accept', by: 'owner', at: pushed };
  const reject = { verb: 'reject', by: 'owner', at: pushed };

  it('is open without answers and superseded on another version', () => {
    expect(resolve(verdictTopic, decision, [], { now, version: 'h1' })).toEqual({ state: 'open' });
    expect(resolve(verdictTopic, decision, [accept], { now, version: 'h2' })).toEqual({
      state: 'superseded',
    });
  });

  it('adds up answers, and a stopping answer wins', () => {
    const second = { ...accept, argument: 'fp2' };
    expect(resolve(verdictTopic, decision, [accept, second], { now, version: 'h1' })).toEqual({
      state: 'answered',
      answers: [accept, second],
    });
    expect(resolve(verdictTopic, decision, [accept, reject], { now, version: 'h1' })).toEqual({
      state: 'answered',
      answers: [reject],
    });
  });

  it('applies the default once the deadline passes', () => {
    const topic: Topic = {
      ...verdictTopic,
      id: 'suppression',
      default: { verb: 'reject', afterDays: 14 },
    };
    const asked: Decision = {
      topic: 'suppression',
      subject: { kind: 'issue', number: 9 },
      askedAt: '2026-11-01T00:00:00Z',
    };
    expect(resolve(topic, asked, [], { now: '2026-11-10T00:00:00Z' })).toEqual({ state: 'open' });
    expect(resolve(topic, asked, [], { now: '2026-11-15T00:00:00Z' })).toEqual({
      state: 'defaulted',
      verb: 'reject',
    });
  });
});

describe('decisionId', () => {
  it('stays the same across versions', () => {
    expect(decisionId(verdictDecision(5, 'h1', pushed))).toBe(
      decisionId(verdictDecision(5, 'h2', pushed)),
    );
    expect(decisionId(verdictDecision(5, 'h1', pushed))).not.toBe(
      decisionId(verdictDecision(6, 'h1', pushed)),
    );
  });
});

describe('subjectText', () => {
  it('names the subject the way the run log does', () => {
    expect(subjectText({ kind: 'pull', number: 154 })).toBe('pull/154');
    expect(subjectText({ kind: 'repository' })).toBe('repository');
    expect(subjectText({ kind: 'indicator', id: 'docs/stale' })).toBe('indicator/docs/stale');
  });
});

describe('usage', () => {
  it('lists the verbs a topic takes', () => {
    expect(usage(verdictTopic, 'fingerprint')).toBe(
      '`/tolva accept [fingerprint]` or `/tolva reject [reason]`',
    );
  });
});
