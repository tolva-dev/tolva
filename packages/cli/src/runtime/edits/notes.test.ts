import type { AgentReport } from '@tolva/agents';
import { describe, expect, it } from 'vitest';
import { blockedDetail, editNotes } from './notes.ts';
import type { AnyEdit } from './outcome.ts';

const report = (fields: Partial<AgentReport> = {}): AgentReport => ({
  schema: 'tolva.agent-report/v1',
  task: { id: 't', kind: 'repair-tests' },
  status: 'done',
  summary: 'Fixed the rounding.',
  result: { cause: 'c' },
  changes: [],
  blockers: [],
  intents: [],
  run: { agent: 'claude', rounds: 1, durationMs: 1, usage: { inputTokens: 1, outputTokens: 1 } },
  ...fields,
});

const passed = (fields: Partial<AgentReport> = {}): AnyEdit => ({
  status: 'passed',
  value: true,
  rounds: [{ report: report(fields), checks: 'passed' }],
});

describe('editNotes', () => {
  it.each([
    [
      'the summary when the lists agree',
      passed({ changes: [{ path: 'a.ts', why: 'why' }] }),
      ['**Agent** (`repair-tests`, done): Fixed the rounding.'],
    ],
    [
      'the changes and where they differ from the diff',
      passed({ changes: [{ path: 'b.ts', why: 'why' }] }),
      [
        '- `b.ts`: why',
        'Changed but not listed by the agent: `a.ts`',
        'Listed by the agent but unchanged: `b.ts`',
      ],
    ],
    [
      'follow-ups the kind allows, and not the dropped ones',
      passed({
        intents: [
          { kind: 'followup', title: 'Split the module', body: 'b' },
          { kind: 'suppress', fingerprint: 'f', reason: 'noise' },
        ],
      }),
      ['- follow-up: Split the module'],
    ],
  ])('shows %s', (_, edit, lines) => {
    const notes = editNotes(edit, ['a.ts']);
    lines.forEach((line) => expect(notes).toContain(line));
    expect(notes).not.toContain('noise');
  });

  it('is empty without a report', () => {
    const failed: AnyEdit = { status: 'failed', detail: 'x', run: report().run, rounds: [] };
    expect(editNotes(failed, [])).toBe('');
  });
});

describe('blockedDetail', () => {
  it.each([
    [[], 'the agent is blocked: s'],
    [
      [{ kind: 'access' as const, detail: 'no token' }],
      'the agent is blocked: s (blocked on access: no token)',
    ],
  ])('names the blockers %#', (blockers, detail) => {
    expect(blockedDetail({ summary: 's', blockers })).toBe(detail);
  });
});
