import { buildTask, runEdit, type Agent, type EditCheck } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import { editedFiles } from '../../../runtime/edits/files.ts';
import { blockedDetail } from '../../../runtime/edits/notes.ts';
import type { TaskBudgets } from '../../../runtime/limits/budget.ts';
import type { AnyEdit } from '../../../runtime/edits/outcome.ts';
import { conflictPrompt, fixPrompt, leftoverMarkers, runTests, tampering } from './agent-repair.ts';

/** An edit call and the files it changed, for the comment and the run log. */
export interface EditRecord {
  edit: AnyEdit;
  files: string[];
}

export interface Revision {
  repository: string;
  head: string;
  base: string;
}

/** What a repair task is about, and the budgets its calls get. */
export interface Repairing {
  revision: Revision;
  budgets?: TaskBudgets | undefined;
}

export type EditFailure = {
  outcome: 'unfixed' | 'conflict' | 'blocked' | 'declined';
  detail: string;
};

export interface AgentEdit {
  record: EditRecord;
  failure?: EditFailure;
}

const testOutputTail = 8_000;

/** Sends the failing test output as a `repair-tests` task; the tests and the weakening check decide. */
export async function repairByAgent(
  path: string,
  agent: Agent,
  { test, isTest, revision, budgets }: Repairing & { test: string; isTest: IsTestFile },
  output: string,
): Promise<AgentEdit> {
  const task = buildTask('repair-tests', {
    budget: budgets?.('repair-tests') ?? {},
    goal: 'Make the failing tests pass without weakening them.',
    instructions: fixPrompt(output),
    context: revision,
    constraints: ['no-test-weakening', 'no-shell'],
  });
  const edit = await runEdit(agent, task, {
    cwd: path,
    check: () => testsPass(path, test, isTest),
  });
  return agentEdit(path, edit, (failed) => ({ outcome: 'unfixed', detail: failed.detail }));
}

/** Sends the conflicted files as a `resolve-conflicts` task; leftover markers decide. */
export async function resolveByAgent(
  path: string,
  agent: Agent,
  sources: string[],
  { revision, budgets }: Repairing,
): Promise<AgentEdit> {
  const task = buildTask('resolve-conflicts', {
    budget: budgets?.('resolve-conflicts') ?? {},
    goal: 'Resolve the merge conflicts so both sides keep working.',
    instructions: conflictPrompt(sources),
    context: { ...revision, files: sources.map((path) => ({ path, why: 'has conflicts' })) },
    constraints: ['no-shell'],
  });
  const edit = await runEdit(agent, task, { cwd: path, check: () => markersGone(path, sources) });
  return agentEdit(path, edit, (failed) => ({
    outcome: 'conflict',
    detail:
      failed.status === 'rejected'
        ? failed.detail
        : `conflicts in ${sources.join(', ')} need a person`,
  }));
}

async function testsPass(path: string, test: string, isTest: IsTestFile): Promise<EditCheck<true>> {
  const weakened = await tampering(path, isTest);
  if (weakened)
    return {
      ok: false,
      refused: true,
      detail: `refused a change that weakens tests (${weakened})`,
    };
  const after = await runTests(path, test);
  if (after.ok) return { ok: true, value: true };
  const left = `Test output:\n${after.output.slice(-testOutputTail)}`;
  return { ok: false, detail: 'the tests still fail after the agent’s change', left };
}

async function markersGone(path: string, sources: string[]): Promise<EditCheck<true>> {
  const left = await leftoverMarkers(path, sources);
  if (left.length === 0) return { ok: true, value: true };
  const files = left.map((file) => `- ${file} still has conflict markers`).join('\n');
  return { ok: false, detail: `conflicts in ${left.join(', ')} need a person`, left: files };
}

type Unsuccessful = Extract<AnyEdit, { status: 'rejected' | 'failed' }>;

/** The edit with its files; blocked and declined stop as such, other failures as the caller says. */
async function agentEdit(
  path: string,
  edit: AnyEdit,
  failed: (edit: Unsuccessful) => EditFailure,
): Promise<AgentEdit> {
  const record = { edit, files: await editedFiles(path) };
  const failure = failureOf(edit, failed);
  return failure ? { record, failure } : { record };
}

function failureOf(edit: AnyEdit, failed: (edit: Unsuccessful) => EditFailure) {
  if (edit.status === 'passed') return undefined;
  if (edit.status === 'rejected' || edit.status === 'failed') return failed(edit);
  if (edit.status === 'blocked')
    return { outcome: 'blocked', detail: blockedDetail(edit.report) } as const;
  return { outcome: 'declined', detail: `the agent declined: ${edit.report.summary}` } as const;
}
