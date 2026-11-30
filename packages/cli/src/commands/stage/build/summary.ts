import type { RoundResult } from './verdict.ts';

/** The heading the running summary lists decisions under; later rounds read them back from it. */
const decisionsHeading = '**Decisions made**';

/** Pure: the decisions an earlier running summary lists, one per line, in order. */
export function decisionsIn(summary: string): string[] {
  const lines = summary.split('\n');
  const start = lines.indexOf(decisionsHeading);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('**'));
  return (end < 0 ? rest : rest.slice(0, end))
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim());
}

/** Pure: the decisions so far: the earlier ones, then this round's that are new. */
export function decisionsSoFar(previous: readonly string[], recorded: readonly string[]): string[] {
  return [...new Set([...previous, ...recorded.map((line) => line.trim()).filter(Boolean)])];
}

/** Pure: the token that answers option `option` of question `question`: `1a`, `2b`, … */
export function choiceToken(question: number, option: number): string {
  return `${question + 1}${'abcde'.charAt(option)}`;
}

/** Pure: the running summary of the idea's body after a round. Its texts were rendered already. */
export function runningSummary(
  round: number,
  decisions: readonly string[],
  result: RoundResult,
  spec: string | undefined,
): string {
  return [
    `**Build discussion** · round ${round} · waiting for the owners`,
    decisionsHeading,
    decisions.length === 0 ? '_None yet._' : decisions.map((line) => `- ${line}`).join('\n'),
    '**Open questions**',
    result.questions.length === 0 ? '_None._' : questionList(result.questions),
    ...specSection(result.specDraft, spec),
  ].join('\n\n');
}

/** Pure: the questions, numbered, each option under it with the token that picks it. */
export function questionList(questions: RoundResult['questions'], command = false): string {
  return questions
    .map((question, index) => {
      const options = question.options.map((option, each) => {
        const token = choiceToken(index, each);
        return `   - \`${command ? `/tolva choose ${token}` : token}\`: ${option}`;
      });
      return [`${index + 1}. ${question.text}`, ...options].join('\n');
    })
    .join('\n');
}

function specSection(draft: RoundResult['specDraft'], spec: string | undefined): string[] {
  if (draft === null || spec === undefined) return ['**Spec draft**', '_None yet._'];
  const claims = draft.acceptanceClaims.map(({ feature, claim }) => `- \`${feature}\`: ${claim}`);
  return [
    `**Spec draft** · revision \`${spec}\``,
    `Goal: ${draft.goal}`,
    `Scope: ${draft.scope}`,
    `Non-goals: ${draft.nonGoals}`,
    ['Acceptance claims:', '', ...(claims.length === 0 ? ['_None yet._'] : claims)].join('\n'),
  ];
}
