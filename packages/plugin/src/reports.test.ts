import { describe, expect, it } from 'vitest';
import { reportedInCi, type ToolFinding } from './reports.ts';
import { reportsOf } from './testing/reports.ts';

const finding = (tool: string): ToolFinding => ({
  tool,
  ruleId: 'r',
  security: false,
  severity: 'low',
  message: 'm',
  uri: 'a.py',
  line: 1,
  stableKey: undefined,
});

describe('reportedInCi', () => {
  const { reports } = reportsOf({ 'tolva-findings': [finding('Ruff'), finding('Semgrep OSS')] });

  it.each([
    ['ruff', true],
    ['semgrep', true],
    ['golangci-lint', false],
  ])('tells whether CI reports %s', async (tool, expected) => {
    expect(await reportedInCi(reports, tool)).toBe(expected);
  });
});
