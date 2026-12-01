import {
  runEdit,
  type Agent,
  type AgentKind,
  type AgentTask,
  type EditCall,
  type EditOutcome,
} from '@tolva/agents';
import type { EventDraft, Evidence } from '@tolva/core';
import { editEvents, type EditScope } from '../edits/events.ts';
import { blockedDetail, declinedDetail } from '../edits/notes.ts';
import type { RecipeOutcome, StepRun } from './run.ts';

/** How the caller fills one agent step: the agent, the task its prompt function built, the checks. */
export interface AgentBinding<K extends AgentKind, T> {
  agent: Agent;
  task: AgentTask & { kind: K };
  cwd: string;
  check: EditCall<K, T>['check'];
  /** Where the step's calls are recorded in the run log. */
  scope: EditScope;
  /** What a passing edit shows, from the checked value. */
  evidence?: (value: T) => Evidence[];
}

/** An agent step ready to run; its types are erased so a recipe can hold steps of any kind. */
export interface BoundAgent<K extends AgentKind = AgentKind, T = unknown> {
  kind: AgentKind;
  /** The agent's name, as its reports give it. */
  agent: string;
  run(record: (event: EventDraft) => void): Promise<AgentStepRun<K, T>>;
}

export interface AgentStepRun<K extends AgentKind, T> extends Omit<StepRun, 'step'> {
  output: EditOutcome<K, T>;
}

/** Runs the binding's task as an edit call and records its `agent/task` and `agent/report` events. */
export function bindAgent<K extends AgentKind, T>(binding: AgentBinding<K, T>): BoundAgent<K, T> {
  return {
    kind: binding.task.kind,
    agent: binding.agent.name,
    run: async (record) => {
      const { agent, task, cwd, check, scope } = binding;
      const edit = await runEdit(agent, task, { cwd, check });
      editEvents(scope, edit).forEach(record);
      const evidence = edit.status === 'passed' ? (binding.evidence?.(edit.value) ?? []) : [];
      const status = edit.status === 'passed' ? ('passed' as const) : ('failed' as const);
      return { status, detail: editDetail(edit), evidence, output: edit };
    },
  };
}

/** The edit outcome of the agent step `step`, typed as its binding was. */
export function stepEdit<K extends AgentKind, T>(
  outcome: RecipeOutcome,
  step: string,
): EditOutcome<K, T> {
  const run = outcome.steps.find((record) => record.step === step);
  if (!run?.output) throw new Error(`the recipe ${outcome.recipe} did not run its step ${step}`);
  return run.output as EditOutcome<K, T>;
}

function editDetail(edit: EditOutcome<AgentKind, unknown>): string | undefined {
  if (edit.status === 'passed') return undefined;
  if (edit.status === 'rejected' || edit.status === 'failed') return edit.detail;
  return edit.status === 'blocked' ? blockedDetail(edit.report) : declinedDetail(edit.report);
}
