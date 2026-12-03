import { isSecurityFix, readFeatures, type IsTestFile, type ReleaseFacts } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { git } from '../../../runtime/git/git.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { daysSince, type ReleaseHistory } from './history.ts';

/** git's empty tree, the base of a repository never released. */
const emptyTree = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** What the trigger reads about the default branch since its last release, all from code. */
export async function releaseFacts(
  root: string,
  history: ReleaseHistory,
  sources: { forge: ForgeView; isTest: IsTestFile; now: Date },
): Promise<ReleaseFacts> {
  const checks = await sources.forge.checks(history.head);
  return {
    changes: history.merged.length,
    lines: await productLines(root, history, sources.isTest),
    days: daysSince(history.taggedAt, sources.now),
    features: await completedFeatures(root, history),
    security: history.messages.filter(isSecurityFix).length,
    red: checks.some((check) => check.conclusion === 'failure'),
  };
}

/** Changed lines since the tag in files that are neither tests nor documentation. */
async function productLines(root: string, history: ReleaseHistory, isTest: IsTestFile) {
  const numstat = await git(root, ['diff', '--numstat', history.tag ?? emptyTree, history.head]);
  return numstat
    .split('\n')
    .map((line) => line.split('\t'))
    .filter(([, , path]) => path !== undefined && !isTest(path) && !isDocument(path))
    .reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0);
}

/** Features that were `goal` at the tag and are `invariant` at the head. */
async function completedFeatures(root: string, history: ReleaseHistory): Promise<string[]> {
  if (!history.tag) return [];
  const [before, after] = await Promise.all(
    [history.tag, history.head].map(async (revision) =>
      readFeatures(await gitFileSystem(root, revision)),
    ),
  );
  const goals = new Set(before?.filter((f) => f.status === 'goal').map((f) => f.id));
  return (after ?? []).filter((f) => f.status === 'invariant' && goals.has(f.id)).map((f) => f.id);
}

function isDocument(path: string): boolean {
  return /\.(md|mdx|txt|rst|adoc)$/i.test(path) || path.startsWith('docs/');
}
