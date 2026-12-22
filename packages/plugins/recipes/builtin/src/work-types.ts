import type { WorkProfile, WorkType } from '@tolva/plugin';

/**
 * The kinds of work the built-in recipes do, with the rules that classify a work as one from its
 * facts. `feature-slice` has none: it is what Build does when nothing else classifies a work.
 */
export const workTypes: WorkType[] = [
  { id: 'feature-slice', summary: 'One planned pull request of an approved spec' },
  {
    id: 'signal-fix',
    summary: 'Findings of one rule, fixed without changing behavior',
    rules: [
      {
        id: 'improve-rule',
        summary: 'Improve fixes the findings of one rule',
        matches: (work) => work.origin === 'improve' && work.rule !== undefined,
      },
    ],
  },
  {
    id: 'perf-improve',
    summary: 'A benchmark made faster without changing behavior, each step measured',
    guidance: [
      'This work makes code faster. Change only what the benchmark exercises and keep every output,',
      'test, and public interface the same; a change that does not measure faster is thrown away.',
    ].join('\n'),
    rules: [
      {
        id: 'bench-rule',
        summary: 'Improve fixes the findings of a bench rule',
        priority: 5,
        matches: (work) => work.origin === 'improve' && /^bench[/-]/.test(work.rule ?? ''),
      },
    ],
  },
  {
    id: 'bug-fix',
    summary: 'A reported bug: reproduced by a failing test first, then fixed',
    guidance: [
      'This work is a bug fix. Find the cause before changing code, keep the fix to what the bug',
      'needs, and leave a test that fails without the fix and passes with it.',
    ].join('\n'),
    rules: [
      labelRule('bug-label', 'The issue is labeled as a bug', /^(type: ?|kind\/)?bug$|:bug$/i),
    ],
  },
  {
    id: 'refactor',
    summary: 'A change of structure whose tests behave the same before and after',
    guidance: [
      'This work is a refactor. Change the structure only: behavior stays the same, and the',
      'existing tests stay as they are and pass before and after.',
    ].join('\n'),
    rules: [
      labelRule(
        'refactor-label',
        'The issue is labeled as a refactor',
        /^(type: ?|kind\/)?refactor(ing)?$/i,
      ),
    ],
  },
  {
    id: 'dependency-update',
    summary: 'An update bot’s dependency update, judged by its upstream change',
    guidance: [
      'This work is a dependency update from an update bot. Judge the upstream change: how far it',
      'jumps, what its release notes and diff break, and whether this repository uses what changed.',
    ].join('\n'),
    rules: [
      {
        id: 'dependency-origin',
        summary: 'An update bot moves a dependency',
        priority: 10,
        matches: (work) => work.origin === 'dependency' && work.dependency !== undefined,
      },
    ],
  },
  {
    id: 'release',
    summary: 'A release candidate: the next version, its notes, and its manifests',
    guidance: [
      'This work is a release. Describe what the merged changes mean for people who use the',
      'product, in their words; never claim a change no listed pull request makes.',
    ].join('\n'),
  },
];

function labelRule(id: string, summary: string, pattern: RegExp) {
  return {
    id,
    summary,
    matches: (work: WorkProfile) => work.labels.some((label) => pattern.test(label)),
  };
}
