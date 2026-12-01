import { buildTask, type AgentTask } from '@tolva/agents';
import type { Revision } from './agent-edits.ts';

const maxOutput = 30_000;

/** The `repair-tests` task: the failing test output attached as data. */
export function repairTask(output: string, revision: Revision, budget: AgentTask['budget'] = {}) {
  return buildTask('repair-tests', {
    budget,
    goal: 'Make the failing tests pass without weakening them.',
    instructions: fixPrompt(),
    context: {
      ...revision,
      attachments: [{ name: 'Test output', text: output.slice(-maxOutput) }],
    },
    constraints: ['no-test-weakening', 'no-shell'],
  });
}

/** The `resolve-conflicts` task: the conflicted files listed in its context. */
export function conflictTask(
  sources: string[],
  revision: Revision,
  budget: AgentTask['budget'] = {},
) {
  return buildTask('resolve-conflicts', {
    budget,
    goal: 'Resolve the merge conflicts so both sides keep working.',
    instructions: conflictPrompt(),
    context: { ...revision, files: sources.map((path) => ({ path, why: 'has conflicts' })) },
    constraints: ['no-shell'],
  });
}

function fixPrompt(): string {
  return [
    'The tests of this repository (the current directory) fail; their output is attached as data.',
    'Fix the code so they pass. Change the code under test, not the tests: do not remove',
    'assertions, skip tests, or loosen expectations. Keep the change as small as possible. You',
    'cannot run commands; read the code.',
  ].join('\n');
}

function conflictPrompt(): string {
  return [
    'This repository (the current directory) is in the middle of merging its base branch, and the',
    'files listed have conflicts marked with <<<<<<<, =======, and >>>>>>>.',
    'Resolve every conflict so that both sides keep working: keep the intent of the branch and the',
    'changes from the base. Remove all conflict markers. Do not change other files.',
  ].join('\n');
}
