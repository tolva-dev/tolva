import { describe, expect, it } from 'vitest';
import { runCheck, type Signal, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, reportsOf, toolsOf } from '@tolva/core/testing';
import { recordedRepository, semgrepOutput } from './semgrep.fixtures.ts';
import { patternFindings, patterns, ruleIdOf } from './index.ts';

const facts = { ...noFacts, languages: ['javascript', 'python', 'semgrep'] };
const recorded = toolsOf({ semgrep: semgrepOutput });

async function signalsOf(tools: ToolSource, files = recordedRepository, extra = {}) {
  const report = await runCheck({
    modules: [patterns],
    fs: memoryFs(files),
    facts,
    tools,
    ...extra,
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

async function fix(signal: Signal | undefined, files: Record<string, string> = recordedRepository) {
  if (!signal) throw new Error('no signal');
  return patternFindings.fix?.(signal, { fs: memoryFs(files), facts: noFacts });
}

describe('patterns module', () => {
  it('reports matches by the rule ids of the repository’s files, security apart', async () => {
    const signals = await signalsOf(recorded);
    expect(
      signals.map((s) => [s.rule, s.location?.startLine, s.value.code, s.severity, s.fixable]),
    ).toEqual(
      expect.arrayContaining([
        ['patterns/security', 3, 'no-eval', 'high', 'agent'],
        ['patterns/findings', 2, 'strict-equality', 'medium', 'deterministic'],
        ['patterns/findings', 5, 'strict-equality', 'medium', 'deterministic'],
        ['patterns/findings', 2, 'print-call', 'low', 'agent'],
      ]),
    );
    expect(signals).toHaveLength(4);
  });

  it('applies the rule’s fix as Semgrep’s autofix writes it, after multi-byte text too', async () => {
    const [first, second] = (await signalsOf(recorded)).filter(
      (s) => s.fixable === 'deterministic',
    );
    const lineOf = async (signal: Signal | undefined, line: number) => {
      const [step] = (await fix(signal)) ?? [];
      return step && 'content' in step ? step.content.split('\n')[line - 1] : undefined;
    };
    expect(await lineOf(first, 2)).toBe("if ((input === 'run')) {");
    expect(await lineOf(second, 5)).toBe(
      "const café = 'é'; if ((café === input)) console.log(café);",
    );
  });

  it('does not fix a file that changed since Semgrep read it', async () => {
    const [signal] = (await signalsOf(recorded)).filter((s) => s.fixable === 'deterministic');
    const changed = { 'src/app.js': "if (input === 'run') {}\n" };
    expect(await fix(signal, changed)).toEqual([]);
  });

  it('leaves Semgrep to the SARIF module when CI reports it', async () => {
    const finding = { tool: 'Semgrep OSS', ruleId: 'r', security: false, severity: 'low' as const };
    const ci = reportsOf({
      'tolva-findings': [
        { ...finding, message: 'm', uri: undefined, line: 1, stableKey: undefined },
      ],
    });
    expect(await signalsOf(recorded, recordedRepository, ci)).toEqual([]);
  });

  it('is skipped with the reason when Semgrep is missing', async () => {
    const report = await runCheck({
      modules: [patterns],
      fs: memoryFs({}),
      facts,
      tools: toolsOf({}),
    });
    expect(report.modules[0]?.reason).toBe('semgrep 1.187.0 is not installed');
  });

  it('does not apply to a repository without Semgrep rules', async () => {
    const report = await runCheck({ modules: [patterns], fs: memoryFs({}), facts: noFacts });
    expect(report.modules).toEqual([
      { id: 'patterns', status: 'skipped', reason: 'not applicable' },
    ]);
  });
});

describe('ruleIdOf', () => {
  it.each([
    ['tmp.tolva-tool-1.tree.no-eval', ['no-eval', 'eval'], 'no-eval'],
    ['tmp.tolva-tool-1.tree..semgrep.js.no-eval', ['js.no-eval', 'no-eval'], 'js.no-eval'],
    ['no-eval', ['no-eval'], 'no-eval'],
    ['tmp.tree.unknown', ['no-eval'], 'tmp.tree.unknown'],
  ])('reads %s', (checkId, ids, expected) => {
    expect(ruleIdOf(checkId, ids)).toBe(expected);
  });
});
