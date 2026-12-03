import {
  compareFeatures,
  diffReports,
  readEvidence,
  readFeatures,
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
import { measure } from '../../quality/check/measure.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { noBundle, type BundledTools } from '../../../runtime/measure/bundled-tools.ts';
import { baselineArtifacts } from '../../../runtime/forge/baseline-artifacts.ts';

export interface Revisions {
  head: string;
  base: string;
  origin: Origin;
  artifacts: ArtifactSource;
  /** Measurement bundles of the head (`--bundle`) and of the base (its CI's), when there are. */
  headBundle?: BundledTools;
  baseBundle?: BundledTools;
}

export async function measureChange(
  root: string,
  revisions: Revisions,
  modules: Module[],
  ctx: CommandContext,
  isTest: IsTestFile,
) {
  const { head, base, origin, artifacts, headBundle, baseBundle } = revisions;
  await fetchHistory(root);
  const history = seriesOf(await readHistory(root));
  const [headFs, baseFs] = await Promise.all([
    gitFileSystem(root, head),
    gitFileSystem(root, base),
  ]);
  const [weights, baseWeights] = await Promise.all([weightsAt(headFs), weightsAt(baseFs)]);
  const options = { modules, context: ctx, history, weights };
  const [after, before] = await Promise.all([
    measure(headFs, { ...options, artifacts, tools: toolSource(ctx, root, head, headBundle) }),
    measure(baseFs, {
      ...options,
      artifacts: baselineArtifacts(artifacts),
      tools: toolSource(ctx, root, base, baseBundle ?? noBundle),
    }),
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

async function weightsAt(fs: FileSystem) {
  return (await loadPurpose(fs))?.weights ?? {};
}

async function featureState(fs: FileSystem, isTest: IsTestFile) {
  return { features: await readFeatures(fs), evidence: await readEvidence(fs, isTest) };
}
