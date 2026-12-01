import {
  runTask,
  stopReason,
  type Agent,
  type AgentReport,
  type AgentTask,
  type TaskOutcome,
} from '@tolva/agents';
import { agentText, parseFeature, parsePurpose } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { draftTask } from './draft-task.ts';
import type { KnowledgeDraft } from './knowledge.ts';
import { clip } from './knowledge-facts.ts';
import { featureMarkdown, purposeMarkdown } from './templates.ts';

export interface Draft {
  purpose?: string;
  features: FileChange[];
  /** The architecture notes and conventions, shaped as agent text. */
  knowledge?: KnowledgeDraft;
  /** The runner failed: a timeout, a crash, or a reply that never fit the schema. */
  error?: string;
  /** The agent reported itself blocked or declined, with its summary and blockers. */
  stopped?: string;
  /** What the call returned, for the run log. */
  outcome: TaskOutcome<'draft-model'>;
}

/** Drafts the purpose and features; a partial draft is used for what in it is valid. */
export async function draftModel(
  agent: Agent,
  cwd: string,
  repository = { repository: '', head: '' },
  budget: AgentTask['budget'] = {},
): Promise<Draft> {
  const outcome = await runTask(agent, draftTask(repository, budget), { cwd });
  if (!outcome.ok) return { features: [], error: outcome.reason, outcome };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { features: [], stopped: stoppedReason(report), outcome };
  return { ...drafted(report.result), outcome };
}

function drafted({ purpose, features, knowledge }: AgentReport<'draft-model'>['result']) {
  const markdown = purposeMarkdown(purpose);
  const files = features
    .map((feature) => ({
      path: `.tolva/features/${feature.id}.md`,
      content: featureMarkdown({ ...feature, status: 'proposed' }),
    }))
    .filter((file) => parseFeature(file.path, file.content).issues.length === 0);
  return {
    ...(parsePurpose(markdown).issues.length === 0 && { purpose: markdown }),
    features: files,
    ...knowledgeOf(knowledge),
  };
}

/** Model text going into a file every agent reads: no comments, so no forged markers, and clipped. */
function knowledgeOf(knowledge: AgentReport<'draft-model'>['result']['knowledge']) {
  if (!knowledge) return {};
  const architecture = agentText(knowledge.architecture, 'paragraph');
  const conventions = knowledge.conventions
    .map((rule) => clip(agentText(rule, 'line'), 240))
    .filter(Boolean)
    .slice(0, 10);
  return architecture || conventions.length > 0 ? { knowledge: { architecture, conventions } } : {};
}

/** `declined: <summary>` or `was blocked: <summary>`, with the blockers. */
export function stoppedReason(report: AgentReport): string {
  return `${report.status === 'declined' ? 'declined' : 'was blocked'}: ${stopReason(report)}`;
}
