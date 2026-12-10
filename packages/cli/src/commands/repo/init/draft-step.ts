import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import type { AgentsFor } from '@tolva/runtime/agents.ts';
import type { FileChange } from '@tolva/runtime/git/git-commit.ts';
import { withWorktree } from '@tolva/runtime/git/worktree.ts';
import { taskBudget } from '@tolva/runtime/limits/budget.ts';
import { draftModel, type Draft } from './draft.ts';
import { draftEvents } from './draft-event.ts';

/** Drafts the purpose and features in a worktree of the default branch and records the call. */
export async function draftWith(
  context: CommandContext,
  agentsFor: AgentsFor,
  { root, base, repo }: { root: string; base: string; repo: string },
) {
  const { reviewer } = agentsFor(context);
  const subject = { repository: repo, head: base };
  const budget = taskBudget(context, 'draft-model', { repo, work: 'init' });
  const draft = await withWorktree(root, base, (cwd) => draftModel(reviewer, cwd, subject, budget));
  draftEvents({ repo, base }, draft).forEach(context.events.record);
  return { agent: reviewer.name, draft };
}

/** The draft when it was asked for, its summary, and the drafted knowledge. */
export async function draftStep(
  context: CommandContext,
  agentsFor: AgentsFor,
  where: { root: string; base: string; repo: string },
) {
  const drafted = context.values.draft ? await draftWith(context, agentsFor, where) : undefined;
  const draft = drafted && draftSummary(drafted);
  const drafts = drafted?.draft.knowledge;
  return { drafted, draft, drafts };
}

/** The draft as `repo:init` reports it: who drafted, what, and why it fell back to templates. */
export function draftSummary({ agent, draft }: { agent: string; draft: Draft }) {
  return {
    agent,
    features: draft.features.length,
    knowledge: draft.knowledge !== undefined,
    ...(draft.error && { error: draft.error }),
    ...(draft.stopped && { stopped: draft.stopped }),
  };
}

/** The templates with the drafted purpose in place and the drafted features added. */
export function withDraft(templates: FileChange[], draft: Draft): FileChange[] {
  const files = templates.map((file) =>
    file.path === '.tolva/purpose.md' && draft.purpose ? { ...file, content: draft.purpose } : file,
  );
  return [...files, ...draft.features];
}
