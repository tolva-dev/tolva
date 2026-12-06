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
import { bundleIdentity, cachedBaseReport } from '../../quality/check/base-cache.ts';
import { measure, type MeasureOptions } from '../../quality/check/measure.ts';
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
  const records = await readHistory(root);
  const history = seriesOf(records);
  const [headFs, baseFs] = await Promise.all([
    gitFileSystem(root, head),
    gitFileSystem(root, base),
  ]);
  const [weights, baseWeights] = await Promise.all([weightsAt(headFs), weightsAt(baseFs)]);
  const options = { modules, context: ctx, history, packageRecords: records, weights };
  const [after, before] = await Promise.all([
    measure(headFs, { ...options, artifacts, tools: toolSource(ctx, root, head, headBundle) }),
    measureBase(root, base, baseFs, {
      ...options,
      artifacts: baselineArtifacts(artifacts, recordedArtifacts(baseBundle)),
      bundle: baseBundle ?? noBundle,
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

/** The base report, measured once for every pull request on the base with the same benchmarks. */
async function measureBase(
  root: string,
  base: string,
  fs: FileSystem,
  {
    bundle,
    ...options
  }: Omit<MeasureOptions, 'tools'> & {
    artifacts: ArtifactSource;
    bundle: BundledTools;
  },
) {
  const measured = { ...options, tools: toolSource(options.context, root, base, bundle) };
  const bench = await options.artifacts.get(reportArtifacts.bench);
  const inputs = { bench: bench ? [...bench] : null, bundle: await bundleIdentity(bundle) };
  const where = { root, revision: base, inputs };
  return cachedBaseReport(where, measured, (withTools) => measure(fs, withTools));
}

/** The artifacts in the bundle the base's CI recorded, which its coverage and tests come from. */
function recordedArtifacts(bundle: BundledTools | undefined): ArtifactSource | undefined {
  return bundle && { get: async (name) => (await bundle.bundle)?.artifacts.get(name) };
}

async function weightsAt(fs: FileSystem) {
  return (await loadPurpose(fs))?.weights ?? {};
}

async function featureState(fs: FileSystem, isTest: IsTestFile) {
  return { features: await readFeatures(fs), evidence: await readEvidence(fs, isTest) };
}
