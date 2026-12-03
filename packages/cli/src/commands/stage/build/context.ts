import { readDiscussion, type DecisionComment, type FileSystem } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { readTriageContext } from '../../repo/triage/context.ts';
import { peopleSince } from './ideas.ts';

/** The most files a round attaches, and the most of each it carries. */
export const fileLimits = { count: 5, chars: 8_000 } as const;

/** What one round of one idea sees, all assembled by code from the default branch and the issue. */
export interface RoundContext {
  purpose: string;
  features: string[];
  idea: Issue;
  /** The person's text of the idea, without tolva's running summary. */
  text: string;
  /** The running summary tolva last wrote; empty before the first round. */
  summary: string;
  /** What people wrote since tolva's last comment, with whether each author may steer. */
  comments: (DecisionComment & { writer: boolean })[];
  /** Files the idea names that exist at the revision, cut to the limit. */
  files: { path: string; text: string }[];
}

/** The purpose and features at `revision`, read once for every idea of a run. */
export async function readModel(root: string, revision: string) {
  const { purpose, features } = await readTriageContext(root, revision, []);
  return { purpose, features, fs: await gitFileSystem(root, revision) };
}

/** Pure but for reading the files the idea names: one idea's round context. */
export async function roundContext(
  model: Awaited<ReturnType<typeof readModel>>,
  idea: Issue,
  comments: readonly DecisionComment[],
  writers: ReadonlySet<string>,
): Promise<RoundContext> {
  const { summary, text } = readDiscussion(idea.body);
  const since = peopleSince(comments).map((each) => ({
    ...each,
    writer: writers.has(each.author),
  }));
  const files = await namedFiles(model.fs, `${idea.title}\n${text}`);
  return {
    purpose: model.purpose,
    features: model.features,
    idea,
    text,
    summary,
    comments: since,
    files,
  };
}

/** Pure: the path-like words of a text, such as `src/orders/export.ts`, in order, once each. */
export function namedPaths(text: string): string[] {
  const words = text.split(/[\s`'"()[\]<>,;]+/).map((word) => word.replace(/[.:!?]+$/, ''));
  return [...new Set(words.filter(isPathLike))];
}

/** The files the text names that exist at the revision, cut to the limits. */
export async function namedFiles(fs: FileSystem, text: string) {
  const read = await Promise.all(
    namedPaths(text).map(async (path) => ({ path, text: await fs.read(path) })),
  );
  return read
    .flatMap(({ path, text: content }) => (content === undefined ? [] : [{ path, text: content }]))
    .slice(0, fileLimits.count)
    .map(({ path, text: content }) => ({ path, text: content.slice(0, fileLimits.chars) }));
}

function isPathLike(word: string): boolean {
  return /^[\w.-]+(\/[\w.-]+)*\.[A-Za-z0-9]+$/.test(word) || /^[\w.-]+(\/[\w.-]+)+$/.test(word);
}
