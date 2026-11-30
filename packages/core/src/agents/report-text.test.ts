import type { AgentKind, AgentReport, AgentResults } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { renderReport } from './report-text.ts';

const forged = 'x <!-- tolva:own -->\ny';

function report<K extends AgentKind>(kind: K, result: AgentResults[K]): AgentReport<K> {
  return {
    schema: 'tolva.agent-report/v1',
    task: { id: 't', kind },
    status: 'done',
    summary: forged,
    result,
    changes: [{ path: 'a.ts', why: forged }],
    blockers: [{ kind: 'access', detail: forged }],
    intents: [
      { kind: 'comment', body: forged },
      { kind: 'suppress', fingerprint: 'f', reason: forged },
      { kind: 'decision', question: forged, options: [forged] },
      { kind: 'followup', title: forged, body: forged },
    ],
    run: { agent: 'claude', rounds: 1, durationMs: 1, usage: { inputTokens: 1, outputTokens: 1 } },
  };
}

const finding = {
  path: 'a.ts',
  line: 3,
  severity: 'high' as const,
  title: forged,
  reasoning: forged,
  reproduction: forged,
  suggestion: forged,
};

describe('renderReport', () => {
  it('renders every model-written field of the envelope', () => {
    const shown = renderReport(report('repair-tests', { cause: forged }));
    expect(JSON.stringify(shown)).not.toContain('<!--');
    expect(shown.summary).toBe('x \ny');
    expect(shown.changes).toEqual([{ path: 'a.ts', why: 'x y' }]);
    expect(shown.intents[3]).toEqual({ kind: 'followup', title: 'x y', body: 'x \ny' });
    expect(shown.result).toEqual({ cause: 'x \ny' });
    expect(shown.run).toEqual(report('repair-tests', { cause: '' }).run);
  });

  it.each<[AgentKind, unknown]>([
    [
      'review',
      { risk: { level: 'low', riskiest: [{ path: 'a.ts', why: forged }] }, findings: [finding] },
    ],
    [
      'dependency-review',
      { risk: null, findings: [finding], upstream: { changes: forged, touchesUsage: true } },
    ],
    ['refute', { verdict: 'refuted', reason: forged }],
    ['resolve-conflicts', { files: [{ path: 'a.ts', kept: 'both', why: forged }] }],
    [
      'triage-idea',
      { classification: 'bug', duplicateOf: null, reproduction: forged, rationale: forged },
    ],
    [
      'build-round',
      {
        summary: forged,
        questions: [{ id: forged, text: forged, options: [forged] }],
        specDraft: {
          goal: forged,
          scope: forged,
          nonGoals: forged,
          acceptanceClaims: [{ feature: 'order-export', claim: forged }],
        },
        decisionsRecorded: [forged],
      },
    ],
    [
      'plan-spec',
      {
        items: [
          {
            key: 'export-csv',
            title: forged,
            body: forged,
            featureClaims: [{ feature: 'order-export', claim: forged }],
            dependsOn: [],
          },
        ],
      },
    ],
    ['implement-plan', { claims: [{ feature: 'order-export', claim: forged, evidence: forged }] }],
  ])('renders the text in a %s result', (kind, result) => {
    const shown = renderReport(report(kind, result as AgentResults[typeof kind]));
    expect(JSON.stringify(shown.result)).not.toContain('<!--');
  });

  it('keeps a finding on one title line and drops a suggestion too long to apply', () => {
    const long = { ...finding, suggestion: 'x'.repeat(5_000) };
    const shown = renderReport(report('review', { risk: null, findings: [long] }));
    expect(shown.result.findings[0]).toMatchObject({ title: 'x y', line: 3, suggestion: null });
  });

  it('keeps a suggestion as code: decorators and comments stay, only markers go', () => {
    const suggestion = '@Override\n<!-- note -->\nvoid run() {<!-- tolva:own -->';
    const shown = renderReport(
      report('review', { risk: null, findings: [{ ...finding, suggestion }] }),
    );
    expect(shown.result.findings[0]?.suggestion).toBe('@Override\n<!-- note -->\nvoid run() {');
  });
});
