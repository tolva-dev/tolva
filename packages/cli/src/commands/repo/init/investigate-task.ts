import { buildTask, type AgentTask } from '@tolva/agents';
import { stringify } from 'yaml';
import type { RuntimeSuggestion } from './runtime-hints.ts';

export interface InvestigateScope {
  repository: string;
  /** The default branch commit the worktree is checked out at. */
  head: string;
  budget: AgentTask['budget'];
}

/** The `investigate-setup` task, given what the repository's files already suggest. */
export function investigateTask(declared: RuntimeSuggestion, scope: InvestigateScope) {
  return buildTask('investigate-setup', {
    goal: 'Find how to set this app up and exercise its entry points, beyond what files declare.',
    instructions: investigatePrompt(),
    context: {
      repository: scope.repository,
      head: scope.head,
      attachments: [{ name: 'Read from files', text: stringify(declared) }],
    },
    budget: scope.budget,
  });
}

function investigatePrompt(): string {
  return [
    'Read this repository (the current directory) and find how to set its app up and check that',
    'it starts. The attachment is what tolva already read from its files; add what they miss.',
    '',
    '- `result.setup`: one plain shell line installing dependencies or building, run once at the',
    '  repository root, or null when the attachment has one or nothing is needed.',
    '- `result.smoke`: up to five checks of entry points the attachment lacks, each a `name`, a',
    '  `run` (one plain shell line run after the setup), and `stdout`, a short text the output',
    '  must contain (null when the exit code alone tells), such as a CLI `--help` printing usage.',
    '',
    'Commands must stay off the network: no URLs, downloads, remotes, or sockets, not even to',
    'localhost. They must finish in seconds and write nothing outside a temporary directory.',
    'Read the code, README, and CI for the real commands; do not guess them. Do not change any',
    'file and do not run anything. Commands that span lines or reach the network are dropped.',
    'Use status "declined" when the files already say everything or the repository has no app.',
  ].join('\n');
}
