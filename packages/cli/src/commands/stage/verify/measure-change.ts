import {
  compareFeatures,
  diffReports,
  readEvidence,
  readFeatures,
  reportArtifacts,
  seriesOf,
  type IsTestFile,
  type ArtifactSource,
  type FileSystem,
  type Module,
  type Origin,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { fetchHistory, readHistory } from '../../../runtime/history/history-store.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { cachedBaseReport } from '../../quality/check/base-cache.ts';
import { measure, type MeasureOptions } from '../../quality/check/measure.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { baselineArtifacts } from '../../../runtime/forge/baseline-artifacts.ts';

export interface Revisions {
  head: string;
  base: string;
  origin: Origin;
  artifacts: ArtifactSource;
}

export async function measureChange(
  root: string,
  revisions: Revisions,
  modules: Module[],
  ctx: CommandContext,
  isTest: IsTestFile,
) {
  const { head, base, origin, artifacts } = revisions;
  await fetchHistory(root);
  const history = seriesOf(await readHistory(root));
  const [headFs, baseFs] = await Promise.all([
    gitFileSystem(root, head),
    gitFileSystem(root, base),
  ]);
  const [weights, baseWeights] = await Promise.all([weightsAt(headFs), weightsAt(baseFs)]);
  const options = { modules, context: ctx, history, weights };
  const [after, before] = await Promise.all([
    measure(headFs, { ...options, artifacts, tools: toolSource(ctx, root, head) }),
    measureBase(root, base, baseFs, { ...options, artifacts: baselineArtifacts(artifacts) }),
  ]);
  const [headFeatures, baseFeatures] = await Promise.all([
    featureState(headFs, isTest),
    featureState(baseFs, isTest),
  ]);
  return {
    headFs,
    baseWeights,
    quality: diffReports(before, after, base),
    features: compareFeatures(baseFeatures, headFeatures, origin),
  };
}

/** The base report, measured once for every pull request on the base with the same benchmarks. */
async function measureBase(
  root: string,
  base: string,
  fs: FileSystem,
  options: Omit<MeasureOptions, 'tools'> & { artifacts: ArtifactSource },
) {
  const measured = { ...options, tools: toolSource(options.context, root, base) };
  const bench = await options.artifacts.get(reportArtifacts.bench);
  const inputs = { bench: bench ? [...bench] : null };
  return cachedBaseReport({ root, revision: base, inputs }, measured, () => measure(fs, measured));
}

async function weightsAt(fs: FileSystem) {
  return (await loadPurpose(fs))?.weights ?? {};
}

async function featureState(fs: FileSystem, isTest: IsTestFile) {
  return { features: await readFeatures(fs), evidence: await readEvidence(fs, isTest) };
}
