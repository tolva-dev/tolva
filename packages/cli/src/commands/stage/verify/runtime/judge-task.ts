import { buildTask, type AgentTask, type ProcessOutput } from '@tolva/agents';
import { stringify } from 'yaml';
import type { JudgedCase } from './run.ts';

export interface JudgeScope {
  repository: string;
  /** The pull request head the cases were run for. */
  head: string;
  budget: AgentTask['budget'];
}

/** The most of each stream the agent reads: the end, where errors and summaries usually are. */
export const streamLimit = 20_000;

/** The `judge-case` task: the case, its expectation, and what its command printed. */
export function judgeTask(claimCase: JudgedCase, output: ProcessOutput, scope: JudgeScope) {
  return buildTask('judge-case', {
    goal: 'Judge whether the recorded output of a claim case meets its expectation.',
    instructions: judgePrompt(),
    context: {
      repository: scope.repository,
      head: scope.head,
      attachments: [
        { name: 'Case', text: stringify(caseOf(claimCase, output)) },
        { name: 'stdout', text: tail(output.stdout) },
        { name: 'stderr', text: tail(output.stderr) },
      ],
    },
    budget: scope.budget,
  });
}

function caseOf(claimCase: JudgedCase, output: ProcessOutput) {
  return {
    ...(claimCase.claim !== undefined && { claim: claimCase.claim }),
    command: claimCase.run,
    expectation: claimCase.judge,
    exitCode: output.exitCode,
  };
}

function tail(text: string): string {
  return text.length <= streamLimit ? text : `…${text.slice(-streamLimit)}`;
}

function judgePrompt(): string {
  return [
    'tolva ran a claim case: a shell command declared on the base branch, whose exact checks',
    '(exit code and expected texts) already passed. Judge only what no exact text could state:',
    'whether the output in the attachments meets the `expectation` in the "Case" attachment.',
    '',
    '- `result.verdict`: "pass" when the output meets the expectation, "fail" when it does not.',
    '- `result.reason`: one line saying what in the output meets or misses it.',
    '- `result.evidence`: the exact text from stdout or stderr the verdict rests on, copied',
    '  verbatim, or null when the point is that something is missing. A failing verdict whose',
    '  evidence is not in the output is discarded.',
    '',
    'Judge the output as recorded; do not run anything or change any file. Use status "blocked"',
    'when the expectation is too vague to judge, with what it should say instead.',
  ].join('\n');
}
