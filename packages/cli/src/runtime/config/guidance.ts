import type { AgentKind } from '@tolva/agents';
import { agentKindNames } from '@tolva/core';
import { gitOrUndefined } from '../git/git.ts';

/** The guidance a repository gives its agents, read from one commit of its base branch. */
export interface RepositoryGuidance {
  /** `.tolva/knowledge.md`: architecture notes and conventions. */
  knowledge?: string | undefined;
  /** `.tolva/prompts/<kind>.md`, by agent kind. */
  kinds: Partial<Record<AgentKind, string>>;
  /** `recipes.<workType>.guidance` files, by work type; absent when the config names none. */
  workTypes?: Record<string, string> | undefined;
}

export const knowledgePath = '.tolva/knowledge.md';
export const promptsDir = '.tolva/prompts';
/** The most characters of one guidance file an agent gets; the rest is cut with a note. */
export const maxGuidanceFile = 20_000;

/**
 * The repository's guidance at `commit`, never the working tree's, so a pull request cannot change
 * the guidance its own agents get. `workTypes` names each work type's guidance file.
 */
export async function guidanceAt(
  cwd: string,
  commit: string,
  workTypes: Record<string, string> = {},
): Promise<RepositoryGuidance> {
  const show = (path: string) => gitOrUndefined(cwd, ['show', `${commit}:${path}`]).then(capped);
  const kinds = await promptKinds(cwd, commit);
  const [knowledge, kindTexts, typeTexts] = await Promise.all([
    show(knowledgePath),
    textsOf(Object.fromEntries(kinds.map((kind) => [kind, `${promptsDir}/${kind}.md`])), show),
    textsOf(workTypes, show),
  ]);
  const types = Object.keys(typeTexts).length > 0 ? { workTypes: typeTexts } : {};
  return { ...(knowledge && { knowledge }), kinds: kindTexts, ...types };
}

async function textsOf(
  paths: Record<string, string>,
  show: (path: string) => Promise<string | undefined>,
): Promise<Record<string, string>> {
  const entries = Object.entries(paths);
  const texts = await Promise.all(entries.map(([, path]) => show(path)));
  return Object.fromEntries(entries.flatMap(([key], i) => (texts[i] ? [[key, texts[i]]] : [])));
}

async function promptKinds(cwd: string, commit: string): Promise<AgentKind[]> {
  const listed = await gitOrUndefined(cwd, ['ls-tree', '--name-only', commit, `${promptsDir}/`]);
  const names = new Set(
    (listed ?? '').split('\n').map((path) => path.slice(promptsDir.length + 1)),
  );
  return agentKindNames.filter((kind) => names.has(`${kind}.md`));
}

function capped(text: string | undefined): string | undefined {
  const trimmed = text?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length <= maxGuidanceFile) return trimmed;
  return `${trimmed.slice(0, maxGuidanceFile)}\n... (cut at ${maxGuidanceFile} characters)`;
}
