import {
  featureStatuses,
  qualityStatus,
  readFeatures,
  type FeatureStatus,
  type HistoryEntry,
  type Hotspot,
  type Module,
  type QualityStatus,
} from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { resolveModules } from '../../../runtime/plugins.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { aspectsSummary, renderAspectsSummary, type AspectsSummary } from './aspects.ts';
import { headHotspots, renderHotspots, type HotspotReader } from './hotspots.ts';

export interface StatusView {
  purpose: { written: boolean; issues: string[] };
  features: Record<FeatureStatus, number>;
  quality: QualityStatus;
  /** Per-aspect scores over the recorded commits, as `quality:tradeoff` has them. */
  aspects: AspectsSummary;
  /** The hottest files at HEAD, by rank; empty without the metrics engine. */
  hotspots: Hotspot[];
}

export function statusCommand(
  modules: Module[] = builtinModules,
  history: (root: string) => Promise<HistoryEntry[]> = readHistory,
  hotspots: HotspotReader = headHotspots,
): Command<StatusView> {
  return {
    name: 'repo:status',
    aliases: ['status'],
    scope: 'read',
    summary: 'Show where the repository stands against its purpose and quality history',
    options: {},
    async run(context) {
      const fs = nodeFileSystem(context.cwd);
      const purpose = await loadPurpose(fs);
      const active = await resolveModules(context, modules);
      const entries = await history(context.cwd);
      const quality = qualityStatus(entries, active, purpose?.weights ?? {});
      const counts = (await readFeatures(fs)).reduce(
        (map, feature) => ({ ...map, [feature.status]: map[feature.status] + 1 }),
        Object.fromEntries(featureStatuses.map((status) => [status, 0])) as Record<
          FeatureStatus,
          number
        >,
      );
      const written = { written: purpose !== undefined, issues: purpose?.issues ?? [] };
      const view = {
        purpose: written,
        features: counts,
        quality,
        aspects: aspectsSummary(context, {
          entries,
          modules: active,
          weights: purpose?.weights ?? {},
        }),
        hotspots: await hotspots(context, active),
      };
      return { result: view, effects: [], exitCode: exitCodes.ok };
    },
    render: renderStatus,
  };
}

function renderStatus(view: StatusView): string {
  return [
    renderStanding(view),
    ...renderAspectsSummary(view.aspects),
    ...renderHotspots(view.hotspots),
  ].join('\n\n');
}

function renderStanding({ purpose, features, quality }: StatusView): string {
  const total = Object.values(features).reduce((sum, n) => sum + n, 0);
  const featureLine =
    total === 0
      ? 'Features: none yet'
      : `Features: ${featureStatuses.map((status) => `${features[status]} ${status}`).join(', ')}`;
  const purposeLine = !purpose.written
    ? 'Purpose: not written (every quality uses normal)'
    : `Purpose: written${purpose.issues.length > 0 ? `, ${purpose.issues.length} issue(s)` : ''}`;
  if (!quality.commit) {
    return `${purposeLine}\n${featureLine}\nQuality: no history yet; run quality:record on the default branch`;
  }
  const aspects = quality.aspects.map((aspect) =>
    [
      `  ${aspect.id} (${aspect.weight})`,
      ...aspect.indicators.map((i) => {
        const trend = i.trend ? ` trend ${i.trend.heading}` : '';
        const value = `${i.value} ${i.unit}`.padStart(16);
        return `    ${i.id.padEnd(40)}${value}  drawdown ${i.drawdown}/${i.tolerance ?? '∞'}${trend}  ${i.status}`;
      }),
    ].join('\n'),
  );
  const header = `Quality at ${quality.commit.slice(0, 7)} (${quality.recordedAt}):`;
  return [`${purposeLine}\n${featureLine}`, [header, ...aspects].join('\n')].join('\n\n');
}
