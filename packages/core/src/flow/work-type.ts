import type { ClassificationRule, FileKind, WorkProfile, WorkType } from '../contracts/plugin.ts';
import type { IsTestFile } from '../model/test-files.ts';

/** How a work got its type: a person's answer, a rule, its plan, a judgment call, or the default. */
export type ClassificationSource = 'override' | 'rule' | 'plan' | 'judgment' | 'default';

/** A work's type and why it has it: the rule id, the answer's author, the model's reason. */
export interface Classification {
  workType: string;
  source: ClassificationSource;
  reason: string;
}

/** What the highest-priority matching rules say; `ambiguous` when they name several types. */
export type RuleMatch =
  | { kind: 'matched'; workType: string; rule: string }
  | { kind: 'ambiguous'; workTypes: string[] }
  | { kind: 'none' };

/** Pure but for the rules: the work types whose rules of the highest matching priority hold. */
export function matchRules(workTypes: readonly WorkType[], work: WorkProfile): RuleMatch {
  const matches = workTypes.flatMap((type) =>
    (type.rules ?? [])
      .filter((rule) => holds(rule, work))
      .map((rule) => ({ workType: type.id, rule: rule.id, priority: rule.priority ?? 0 })),
  );
  const top = Math.max(...matches.map(({ priority }) => priority));
  const best = matches.filter(({ priority }) => priority === top);
  const types = [...new Set(best.map(({ workType }) => workType))];
  const [first] = best;
  if (!first) return { kind: 'none' };
  if (types.length > 1) return { kind: 'ambiguous', workTypes: types };
  return { kind: 'matched', workType: first.workType, rule: first.rule };
}

/** Pure: what kind of file a path is, as classification rules see it. */
export function fileKind(path: string, isTest: IsTestFile): FileKind {
  if (isTest(path)) return 'test';
  return docsPattern.test(path) ? 'docs' : 'code';
}

const docsPattern = /(^|\/)docs?\/|\.(md|mdx|markdown|rst|adoc|txt)$/i;

/** A rule that throws classifies nothing, so one plugin cannot stop every work. */
function holds(rule: ClassificationRule, work: WorkProfile): boolean {
  try {
    return rule.matches(work);
  } catch {
    return false;
  }
}
