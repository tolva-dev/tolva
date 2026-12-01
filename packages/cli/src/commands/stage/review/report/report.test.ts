import { describe, expect, it } from 'vitest';
import { fakeSite } from '../../../../runtime/forge/forge.fixtures.ts';
import { version } from '../../../../runtime/cli/version.ts';
import { reviewReport } from './index.ts';
import { fingerprintOf } from './placed.ts';
import { head, offByOne, sampleInput, staleDocs } from './report.fixtures.ts';

const blob = `https://github.com/o/r/blob/${head}`;

describe('reviewReport', () => {
  it('leads with the verdict, what needs a person, how to answer, and the counts', () => {
    const [title, , attention, , counts] = reviewReport(sampleInput()).body.split('\n');
    expect(title).toBe('## tolva review: 🟡 needs a decision');
    expect(attention).toBe(
      '**2 need a decision.** Answer in a comment with `/tolva accept [fingerprint]` or `/tolva reject [reason]`.',
    );
    expect(counts).toBe(
      `3 findings (2 🔴 high, 1 🟡 low) · 2 refuted · head [\`c3f8bb0\`](https://github.com/o/r/commit/${head})`,
    );
  });

  it('links the riskiest places into the head and leaves upstream places unlinked', () => {
    const { body } = reviewReport(sampleInput());
    expect(body).toContain('### Risk: 🟠 medium');
    expect(body).toContain(`- [\`src/range.ts\`](${blob}/src/range.ts): every caller`);
    expect(body).toContain('- `upstream:lodash/range.js`: compared against lodash semantics');
  });

  it('tables every finding with a link and the accept command or fingerprint to copy', () => {
    const { body } = reviewReport(sampleInput());
    expect(body).toContain(
      `| 🔴 high | Range drops its last element | [\`src/range.ts:12\`](${blob}/src/range.ts#L12) | \`/tolva accept ${fingerprintOf(offByOne)}\` |`,
    );
    expect(body).toContain(`(below) | \`${fingerprintOf(staleDocs)}\` |`);
    expect(body).toContain('<summary>ℹ️ <b>Outside the changed lines</b> · 1 finding</summary>');
    expect(body).toContain('(CodeRabbit) | `/tolva accept ');
  });

  it('posts findings on added lines with a suggestion and the reproduction collapsed', () => {
    const [comment] = reviewReport(sampleInput()).comments;
    expect(comment).toMatchObject({ path: 'src/range.ts', line: 12 });
    expect(comment?.body).toContain('```suggestion\n  for (let i = start; i <= end; i++) {\n```');
    expect(comment?.body).toContain('<summary>Reproduction</summary>');
    expect(reviewReport(sampleInput()).body).not.toContain('```suggestion\nrange(1, 3)');
  });

  it('fences suggestions that contain backticks with a longer fence', () => {
    const outcome = {
      ...sampleInput().outcome,
      findings: [{ ...offByOne, suggestion: 'a ``` b' }],
    };
    const [comment] = reviewReport(sampleInput({ outcome })).comments;
    expect(comment?.body).toContain('````suggestion\na ``` b\n````');
  });

  it('collapses external reviewers with what the refuter said and why', () => {
    const { body } = reviewReport(sampleInput());
    expect(body).toContain('<summary>ℹ️ <b>CodeRabbit</b> · 1 kept, 1 refuted by claude</summary>');
    expect(body).toContain('**Missing input check**');
    expect(body).toContain('❌ refuted: The caller validates both arguments.');
    const error = {
      status: 'error' as const,
      reviewer: 'coderabbit',
      reviewerName: 'CodeRabbit',
      refuter: 'none',
      findings: [],
      refuted: 0,
      error: 'no run',
    };
    expect(reviewReport(sampleInput({ external: [error] })).body).toContain(
      'CodeRabbit</b> · did not review',
    );
    const unnamed = { ...error, reviewer: 'bugbot' };
    delete (unnamed as { reviewerName?: string }).reviewerName;
    expect(reviewReport(sampleInput({ external: [unnamed] })).body).toContain(
      'bugbot</b> · did not review',
    );
  });

  it('ends with tolva, the agents, what it cost, and how to re-run', () => {
    expect(reviewReport(sampleInput()).body.split('\n').at(-1)).toBe(
      `<sub>tolva ${version} · reviewed by claude, refuted by codex · 4 call(s), 32k tokens, $0.42 · re-run with \`tolva stage:review 5 --force\`</sub>`,
    );
  });

  it('caps findings and stays within GitHub’s limit', () => {
    const many = Array.from({ length: 40 }, (_, index) => ({
      ...staleDocs,
      title: `Finding ${index}`,
      reasoning: 'x'.repeat(4_000),
    }));
    const { body } = reviewReport(
      sampleInput({ outcome: { ...sampleInput().outcome, findings: many } }),
    );
    expect(body.length).toBeLessThan(fakeSite.limits.commentChars);
    expect(body).toContain('- … 16 more findings');
  });
});
