import type { AgentReport, TaskOutcome } from '@tolva/agents';
import { describe, expect, it } from 'vitest';
import { triageVerdict, type TriageResult } from './verdict.ts';

const run = {
  agent: 'claude',
  rounds: 1,
  durationMs: 1,
  usage: { inputTokens: 1, outputTokens: 1 },
};
const task = { id: 't1', kind: 'triage-idea' } as const;

function outcome(
  result: Partial<TriageResult>,
  status: AgentReport['status'] = 'done',
): TaskOutcome<'triage-idea'> {
  const full: TriageResult = {
    classification: 'in-scope',
    duplicateOf: null,
    reproduction: null,
    rationale: 'Fits <!-- tolva:own --> the users.',
    ...result,
  };
  const report: AgentReport<'triage-idea'> = {
    schema: 'tolva.agent-report/v1',
    task,
    status,
    summary: 'triaged',
    result: full,
    changes: [],
    blockers: status === 'done' ? [] : [{ kind: 'information', detail: 'empty issue' }],
    intents: [],
    run,
  };
  return { ok: true, task, report } as unknown as TaskOutcome<'triage-idea'>;
}

const open = new Set([4, 9]);

describe('triageVerdict', () => {
  it('renders the model text and keeps only the class field', () => {
    const verdict = triageVerdict(outcome({ duplicateOf: 4, reproduction: 'x' }), 9, open);
    expect(verdict).toEqual({
      ok: true,
      result: {
        classification: 'in-scope',
        duplicateOf: null,
        reproduction: null,
        rationale: 'Fits  the users.',
      },
    });
  });

  it.each<[string, TaskOutcome<'triage-idea'>, string]>([
    [
      'a duplicate of a closed issue',
      outcome({ classification: 'duplicate', duplicateOf: 2 }),
      'skipped',
    ],
    ['a duplicate of itself', outcome({ classification: 'duplicate', duplicateOf: 9 }), 'skipped'],
    ['a duplicate of nothing', outcome({ classification: 'duplicate' }), 'skipped'],
    ['a blocked report', outcome({}, 'blocked'), 'skipped'],
    ['a declined report', outcome({}, 'declined'), 'skipped'],
    [
      'a runner failure',
      { ok: false, task, reason: 'timed out', run } as unknown as TaskOutcome<'triage-idea'>,
      'failed',
    ],
  ])('gives no triage for %s', (_name, given, expected) => {
    const verdict = triageVerdict(given, 9, open);
    expect(verdict.ok ? 'ok' : verdict.outcome).toBe(expected);
  });

  it('keeps a duplicate of another open idea and a bug reproduction', () => {
    const duplicate = triageVerdict(
      outcome({ classification: 'duplicate', duplicateOf: 4 }),
      9,
      open,
    );
    const bug = triageVerdict(outcome({ classification: 'bug', reproduction: 'run x' }), 9, open);
    expect(duplicate.ok && duplicate.result.duplicateOf).toBe(4);
    expect(bug.ok && bug.result.reproduction).toBe('run x');
  });
});
