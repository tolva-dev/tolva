import { qualityStatus, type HistoryEntry, type Module, type QualityStatus } from '@tolva/core';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command } from '../command.ts';
import { nodeFileSystem } from '../filesystem.ts';
import { readHistory } from '../history-store.ts';
import { loadPurpose } from '../purpose.ts';

export interface StatusView {
  purpose: { written: boolean; issues: string[] };
  quality: QualityStatus;
}

export function statusCommand(
  modules: Module[] = builtinModules,
  history: (root: string) => Promise<HistoryEntry[]> = readHistory,
): Command<StatusView> {
  return {
    name: 'repo:status',
    aliases: ['status'],
    scope: 'read',
    summary: 'Show where the repository stands against its purpose and quality history',
    options: {},
    async run(context) {
      const purpose = await loadPurpose(nodeFileSystem(context.cwd));
      const quality = qualityStatus(await history(context.cwd), modules, purpose?.weights ?? {});
      const view = {
        purpose: { written: purpose !== undefined, issues: purpose?.issues ?? [] },
        quality,
      };
      return { result: view, effects: [], exitCode: exitCodes.ok };
    },
    render: renderStatus,
  };
}

function renderStatus({ purpose, quality }: StatusView): string {
  const purposeLine = !purpose.written
    ? 'Purpose: not written (every quality uses normal)'
    : `Purpose: written${purpose.issues.length > 0 ? `, ${purpose.issues.length} issue(s)` : ''}`;
  if (!quality.commit)
    return `${purposeLine}\nQuality: no history yet; run quality:record on the default branch`;
  const aspects = quality.aspects.map((aspect) =>
    [
      `  ${aspect.id} (${aspect.weight})`,
      ...aspect.indicators.map((i) => {
        const trend = i.trend ? ` trend ${i.trend.heading}` : '';
        return `    ${i.id.padEnd(40)}${String(i.value).padStart(4)}  drawdown ${i.drawdown}/${i.tolerance ?? '∞'}${trend}  ${i.status}`;
      }),
    ].join('\n'),
  );
  const header = `Quality at ${quality.commit.slice(0, 7)} (${quality.recordedAt}):`;
  return [purposeLine, [header, ...aspects].join('\n')].join('\n\n');
}
