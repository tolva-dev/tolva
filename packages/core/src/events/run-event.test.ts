import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { subjectText } from '../decisions/decisions.ts';
import { parseRunEvent } from './run-event.ts';
import { parseSubject } from './subjects.ts';

const event = {
  id: '01JE3000000000000000000000',
  run: '01JE2000000000000000000000',
  at: '2026-11-30T09:12:44.000Z',
  repo: 'tolva-dev/tolva',
  subject: { kind: 'pull', number: 154 },
  version: 'c3f8bb0',
  kind: 'verdict',
  v: 1,
  payload: { status: 'tolva/verify', verdict: 'pass', findings: { inform: ['fp1'] } },
};

describe('parseSubject', () => {
  it.each([
    ['pull/154', { kind: 'pull', number: 154 }],
    ['issue/9', { kind: 'issue', number: 9 }],
    ['repository', { kind: 'repository' }],
    ['pull/x', undefined],
    ['pull/0', undefined],
    ['branch/1', undefined],
    ['pull/1/2', undefined],
  ])('reads %s', (text, expected) => {
    expect(parseSubject(text)).toEqual(expected);
  });

  it('is the inverse of subjectText', () => {
    expect(subjectText(parseSubject('pull/154') ?? { kind: 'repository' })).toBe('pull/154');
  });
});

describe('parseRunEvent', () => {
  it('accepts an envelope whose payload matches its kind', () => {
    expect(parseRunEvent(event)).toEqual(event);
  });

  it.each([
    ['an unknown kind', { ...event, kind: 'nope' }],
    ['a payload of another kind', { ...event, payload: { command: 'x', args: [], code: 0 } }],
    ['a bad time', { ...event, at: 'yesterday' }],
    ['a bad subject', { ...event, subject: { kind: 'branch' } }],
  ])('rejects %s', (_, value) => {
    expect(() => parseRunEvent(value)).toThrow();
  });

  it('accepts a plugin kind only with the schema its plugin registered', () => {
    const payload = { parse: (value: unknown) => z.object({ env: z.string() }).parse(value) };
    const deploy = { ...event, kind: 'p:deploy', payload: { env: 'prod' } };
    const plugins = [{ id: 'p:deploy' as const, payload }];
    expect(parseRunEvent(deploy, plugins)).toEqual(deploy);
    expect(() => parseRunEvent(deploy)).toThrow('unknown run log event kind: p:deploy');
    expect(() => parseRunEvent({ ...deploy, payload: { env: 1 } }, plugins)).toThrow();
    expect(() => parseRunEvent({ ...deploy, kind: 'q:deploy' }, plugins)).toThrow();
  });
});

describe('agent/report payloads', () => {
  const report = {
    schema: 'tolva.agent-report/v1',
    task: { id: '01JD', kind: 'refute' },
    status: 'done',
    summary: 'Guarded above.',
    result: { verdict: 'refuted', reason: 'guarded above' },
    changes: [],
    blockers: [],
    intents: [],
    run: { agent: 'codex', rounds: 1, durationMs: 900, usage: { inputTokens: 1, outputTokens: 2 } },
  };
  const agentEvent = (payload: object) => ({
    ...event,
    kind: 'agent/report',
    payload: { stage: 'review', agent: 'claude', outcome: 'ran', ...payload },
  });

  it('carries the full reports behind an outcome', () => {
    expect(parseRunEvent(agentEvent({ reports: [report] })).payload).toMatchObject({
      reports: [report],
    });
    expect(parseRunEvent(agentEvent({})).payload).not.toHaveProperty('reports');
  });

  it('rejects a report that breaks its kind', () => {
    const broken = { ...report, result: { verdict: 'maybe' } };
    expect(() => parseRunEvent(agentEvent({ reports: [broken] }))).toThrow();
  });
});
