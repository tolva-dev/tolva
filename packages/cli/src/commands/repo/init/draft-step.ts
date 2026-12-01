import type { CommandContext } from '../../../runtime/cli/command.ts';
import type { AgentPicker } from '../../../runtime/agents.ts';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { draftModel, type Draft } from './draft.ts';
import { draftEvents } from './draft-event.ts';

/** Drafts the purpose and features in a worktree of the default branch and records the call. */
export async function draftWith(
  context: CommandContext,
  agentsFor: AgentPicker,
  { root, base, repo }: { root: string; base: string; repo: string },
) {
  const { reviewer } = agentsFor(context);
  const subject = { repository: repo, head: base };
  const budget = taskBudget(context, 'draft-model', { repo, work: 'init' });
  const draft = await withWorktree(root, base, (cwd) => draftModel(reviewer, cwd, subject, budget));
  draftEvents({ repo, base }, draft).forEach(context.events.record);
  return { agent: reviewer.name, draft };
}

/** The templates with the drafted purpose in place and the drafted features added. */
export function withDraft(templates: FileChange[], draft: Draft): FileChange[] {
  const files = templates.map((file) =>
    file.path === '.tolva/purpose.md' && draft.purpose ? { ...file, content: draft.purpose } : file,
  );
  return [...files, ...draft.features];
}
