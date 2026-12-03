import { describe, expect, it } from 'vitest';
import { version } from '../../../../runtime/cli/version.ts';
import { verifyReport } from './index.ts';
import { fitted } from '../../../../runtime/report/limit.ts';
import { fakeSite } from '../../../../runtime/forge/forge.fixtures.ts';
import { ranges } from '../../../../runtime/report/links.ts';
import { head, indicator, quality, sampleInput, signal } from './report.fixtures.ts';

const blob = `https://github.com/o/r/blob/${head}`;

describe('verifyReport', () => {
  it('leads with the verdict, what needs a person, and how to answer', () => {
    const report = verifyReport(sampleInput());
    const [title, , attention] = report.split('\n');
    expect(title).toBe('## tolva verify: ❌ fail');
    expect(attention).toBe(
      '**2 findings block the merge · 1 needs a decision.** Answer in a comment with `/tolva accept [fingerprint]` or `/tolva reject [reason]`.',
    );
    expect(report.indexOf('### Blocks the merge')).toBeLessThan(report.indexOf('### Checks'));
  });

  it('says the work type under the head, and how a person sets or changes it', () => {
    const classification = {
      workType: 'refactor',
      source: 'override' as const,
      reason: '@o answered',
    };
    const typed = verifyReport({ ...sampleInput(), typed: { classification, recipe: 'refactor' } });
    expect(typed).toContain(
      '**Work type** `refactor` (override: @o answered) · `/tolva type <work-type>` on this pull request changes it',
    );
    expect(verifyReport(sampleInput())).toContain('**Work type** none · `/tolva type <work-type>`');
  });

  it('gives each finding a severity badge, evidence link, and copyable accept command', () => {
    const { outcome } = sampleInput();
    const breach = outcome.findings.find((each) => each.kind === 'indicators/breach');
    expect(verifyReport(sampleInput())).toContain(
      `- 🔴 high · \`complexity/function-length\` went from ok to breach · [view](${blob}/src/report.ts) · \`/tolva accept ${breach?.fingerprint}\``,
    );
  });

  it('collapses every check with real data and links into the head', () => {
    const report = verifyReport(sampleInput());
    expect(report).toContain('<summary>✅ <b>CI</b> · pass (2 checks)</summary>');
    expect(report).toContain('| ✅ | [test](https://github.com/o/r/actions/runs/1) | success |');
    expect(report).toContain(
      '| `complexity/function-length` | 1 → 6 signals | 1 | 3 | ❌ ok → breach |',
    );
    expect(report).toContain('1 indicator unchanged.');
    expect(report).toContain('**`complexity/function-length`** · 2 · 🟠 medium');
    expect(report).toContain(
      `- [\`src/limit.ts:40\`](${blob}/src/limit.ts#L40) complexity/function-length at line 40`,
    );
    expect(report).toContain('| Product code lines | 940 (budget 1000) |');
    expect(report).toContain(
      '| Tests, documentation, generated files, lockfiles | 820 lines, not counted |',
    );
    expect(report).toContain(`[3-5](${blob}/src/report.ts#L3-L5), [9](${blob}/src/report.ts#L9)`);
  });

  it('groups changed files by area and ends with the tolva version and base policy', () => {
    const report = verifyReport(sampleInput());
    expect(report).toContain('**cli** · 2 files');
    expect(report).toContain('**other** · 1 file');
    expect(report).toContain(
      `| [\`pnpm-lock.yaml\`](${blob}/pnpm-lock.yaml) | +500 | −20 | generated |`,
    );
    expect(report.split('\n').at(-1)).toBe(
      `<sub>tolva ${version} · policy from \`main\` at [\`ddddddd\`](https://github.com/o/r/commit/${'d'.repeat(40)}) · re-run with \`tolva stage:verify 5\`</sub>`,
    );
  });

  it('says nothing needs a person, and which answers did not count', () => {
    const input = {
      ...sampleInput(),
      outcome: { ...sampleInput().outcome, verdict: 'pass' as const, findings: [] },
    };
    const ignored = { verb: 'approve', by: 'a', at: '', because: 'not-an-option' as const };
    const report = verifyReport({ ...input, ignoredAnswers: [ignored] });
    expect(report).toContain('**Nothing needs a person.**');
    expect(report).not.toContain('Answer in a comment');
    expect(report).toContain(
      '- `/tolva approve` by @a: not an option here; the verdict takes `accept` or `reject`',
    );
  });

  it('stays within the comment limit with thousands of signals and files', () => {
    const signals = Array.from({ length: 5000 }, (_, index) =>
      signal(`rule/${index % 300}`, `src/f${index}.ts`, index + 1),
    );
    const files = Array.from({ length: 3000 }, (_, index) => ({
      ...{ path: `src/${'deep/'.repeat(10)}f${index}.ts`, added: 1, removed: 0 },
      ...{ generated: false, counted: true, test: false, deleted: false },
    }));
    const base = sampleInput();
    const measured = quality([indicator('noise', 0, 5000, signals)]);
    const report = verifyReport({ ...base, quality: measured, change: { budget: 1000, files } });
    expect(report.length).toBeLessThanOrEqual(fakeSite.limits.commentChars);
    expect(report).toContain('- … 280 more rules');
    expect(report).toContain('- … 2950 more files');
  });
});

describe('fitted', () => {
  it('leaves out sections that do not fit and says so, keeping the footer', () => {
    const big = ['x'.repeat(2000)];
    const body = fitted(['head'], [['small'], big, ['also small']], ['footer'], {
      name: 'GitHub',
      limits: { commentChars: 3000 },
    });
    expect(body).toBe(
      "head\nsmall\nalso small\n_1 section(s) left out to stay within GitHub's comment limit._\n\nfooter",
    );
  });
});

describe('ranges', () => {
  it('folds line numbers into contiguous ranges', () => {
    expect(ranges([9, 3, 4, 5, 14, 15])).toEqual([
      [3, 5],
      [9, 9],
      [14, 15],
    ]);
  });
});
