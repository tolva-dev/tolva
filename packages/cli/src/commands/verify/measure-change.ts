import {
  compareFeatures,
  diffReports,
  readEvidence,
  readFeatures,
  seriesOf,
  type ArtifactSource,
  type FileSystem,
  type Module,
  type Origin,
} from '@tolva/core';
import type { CommandContext } from '../../command.ts';
import { gitFileSystem } from '../../git-filesystem.ts';
import { fetchHistory, readHistory } from '../../history-store.ts';
import { loadPurpose } from '../../purpose.ts';
import { measure } from '../check/measure.ts';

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
) {
  const { head, base, origin, artifacts } = revisions;
  await fetchHistory(root);
  const history = seriesOf(await readHistory(root));
  const [headFs, baseFs] = await Promise.all([
    gitFileSystem(root, head),
    gitFileSystem(root, base),
  ]);
  const weights = (await loadPurpose(headFs))?.weights ?? {};
  const options = { modules, context: ctx, history, weights };
  const [after, before] = await Promise.all([
    measure(headFs, { ...options, artifacts }),
    measure(baseFs, options),
  ]);
  const [headFeatures, baseFeatures] = await Promise.all([
    featureState(headFs),
    featureState(baseFs),
  ]);
  return {
    headFs,
    quality: diffReports(before, after, base),
    features: compareFeatures(baseFeatures, headFeatures, origin),
  };
}

async function featureState(fs: FileSystem) {
  return { features: await readFeatures(fs), evidence: await readEvidence(fs) };
}
