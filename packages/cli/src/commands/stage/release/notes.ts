import { runTask, type TaskOutcome } from '@tolva/agents';
import { renderReport, type ReleaseProse } from '@tolva/core';
import { taskAgent, type AgentsFor } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { dailyBudgetLimit, taskBudget } from '../../../runtime/limits/budget.ts';
import { withinWork } from '../../../runtime/limits/work.ts';
import { withWorkType, type RecipeSettings } from '../../../runtime/recipes/settings.ts';
import { draftEvents } from '../../repo/init/draft-event.ts';
import { notesTask, type NotesInput } from './notes-task.ts';

/** The stage `draft-release-notes` calls are recorded and budgeted under. */
export const notesWork = 'release';

export interface NotesSources {
  repo: string;
  head: string;
  agentsFor: AgentsFor;
  settings: RecipeSettings;
}

/**
 * The prose of a bounded `draft-release-notes` call, when an agent is available and the day's
 * budget allows it; undefined otherwise, and the notes then list the titles code collected.
 */
export async function draftNotes(
  ctx: CommandContext,
  input: NotesInput,
  sources: NotesSources,
): Promise<ReleaseProse | undefined> {
  const scope = { repo: sources.repo, work: notesWork };
  const agent = pickedAgent(ctx, sources);
  if (!agent || input.entries.length === 0 || dailyBudgetLimit(ctx, scope)) return undefined;
  const budget = withinWork(taskBudget(ctx, 'draft-release-notes', scope), sources.settings.budget);
  const task = notesTask(input, { repository: sources.repo, head: sources.head, budget });
  const outcome = await runTask(agent, withWorkType(task, sources.settings), { cwd: ctx.cwd });
  const prose = proseOf(outcome);
  const error = prose ? undefined : 'the call wrote no usable notes';
  draftEvents(
    { repo: sources.repo, base: sources.head, stage: notesWork },
    { outcome, ...(error && { error }) },
  ).forEach(ctx.events.record);
  return prose;
}

function pickedAgent(ctx: CommandContext, { agentsFor, settings }: NotesSources) {
  try {
    return taskAgent(agentsFor(ctx), settings.agents['draft-release-notes']);
  } catch {
    return undefined;
  }
}

function proseOf(outcome: TaskOutcome<'draft-release-notes'>): ReleaseProse | undefined {
  if (!outcome.ok || outcome.report.status !== 'done') return undefined;
  return renderReport(outcome.report).result;
}
