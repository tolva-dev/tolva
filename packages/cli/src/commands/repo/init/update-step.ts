import type { Effect, FileSystem } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import type { WriteAccess } from '../../../runtime/writer/access.ts';
import { knowledgePath, type KnowledgeDraft, type KnowledgeFacts } from './knowledge.ts';
import { updatedKnowledge, type KnowledgeRefresh } from './knowledge-update.ts';
import { refreshedFiles } from './generated-update.ts';
import { proposeInit } from './propose.ts';
import type { InitInvestigation, InitResult, InitUpdate, KnowledgeOutcome } from './render.ts';
import type { RuntimeSuggestion } from './runtime-hints.ts';
import { updateBody } from './update-body.ts';
import { refreshRuntime, type RuntimeRefresh } from './update.ts';

export const updateBranch = 'tolva/init-update';
const title = 'chore: refresh the recorded tolva setup';
const configPath = '.tolva/config.yml';

interface Updating {
  repo: string;
  fs: FileSystem;
  base: string;
  defaultBranch: string;
  runtime: RuntimeSuggestion;
  knowledge: KnowledgeFacts;
  /** The purpose and workflow as tolva would write them now, unstamped. */
  generated: FileChange[];
  draft?: KnowledgeDraft;
  investigation?: InitInvestigation;
}

/**
 * Refreshes what tolva recorded in a repository set up already, as a pull request: the
 * commented-out runtime setup, the marked sections of `.tolva/knowledge.md`, and the purpose and
 * workflow while nobody edited them.
 */
export async function updateSetup(
  context: CommandContext,
  access: WriteAccess,
  updating: Updating,
): Promise<{ result: InitResult; effects: Effect[] }> {
  const { repo, fs, base, defaultBranch, investigation } = updating;
  const config = await fs.read(configPath);
  if (config === undefined)
    throw new CliError(`${configPath} is not on ${defaultBranch}; run repo:init first`);
  const refresh = refreshRuntime(config, updating.runtime);
  const knowledge = updatedKnowledge(
    await fs.read(knowledgePath),
    updating.knowledge,
    updating.draft,
  );
  const generated = await refreshedFiles(fs, updating.generated);
  const update = { ...updateOf(refresh, knowledge), generated: generated.outcomes };
  const common = { branch: updateBranch, base: defaultBranch, files: [], alreadyOpen: false, repo };
  const result = { ...common, update, ...(investigation && { investigation }) };
  const changes = [...changesOf(refresh, knowledge), ...generated.changes];
  if (changes.length === 0) return { result, effects: [] };
  const body = updateBody(update, investigation);
  const proposal = { base, defaultBranch, branch: updateBranch, title, body, changes };
  const { pullRequest, effects } = await proposeInit(context, access, proposal);
  return { result: { ...result, ...(pullRequest && { pullRequest }) }, effects };
}

function updateOf(refresh: RuntimeRefresh, knowledge: KnowledgeRefresh): InitUpdate {
  return {
    added: refresh.kind === 'refreshed' ? refresh.added : [],
    ...(refresh.kind === 'unreadable' && { unreadable: refresh.reason }),
    knowledge: outcomeOf(knowledge),
  };
}

function outcomeOf(knowledge: KnowledgeRefresh): KnowledgeOutcome {
  if (knowledge.kind === 'refreshed') return { kind: 'refreshed', sections: knowledge.sections };
  return knowledge.kind === 'created' ? { kind: 'created' } : knowledge;
}

function changesOf(refresh: RuntimeRefresh, knowledge: KnowledgeRefresh): FileChange[] {
  const config =
    refresh.kind === 'refreshed' ? [{ path: configPath, content: refresh.content }] : [];
  const notes = 'content' in knowledge ? [{ path: knowledgePath, content: knowledge.content }] : [];
  return [...config, ...notes];
}
