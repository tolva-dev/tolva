import type { LogView } from '../../log/index.ts';
import {
  bytesText,
  overLimit,
  storageReport,
  type StoreUsage,
} from '@tolva/runtime/storage/usage.ts';
import { configPart } from './config-tree.ts';
import { html, time, type Html } from './html.ts';
import { badge, section, stats, table } from './parts.ts';
import { readCommand } from './read.ts';
import type { View } from './view.ts';

/** Each store tolva keeps on this machine: where, how much it holds against its limit, and the last prune. */
export const storageView: View = {
  path: '/settings/storage',
  label: 'Storage',
  scope: 'settings',
  async render({ ctx }) {
    const [report, pruned] = await Promise.all([
      storageReport({ env: ctx.env, home: ctx.home, owner: ctx.config.owner }),
      readCommand<LogView>(ctx, ['operate:log', '--kind', 'storage/pruned', '--limit', '1']),
    ]);
    const last = pruned.ok ? pruned.result.events[0] : undefined;
    const owner = ctx.config.owner;
    return {
      title: 'Storage',
      lede: 'What tolva keeps on this machine and how much of each store’s limit it uses; operate:prune trims a store over its limit.',
      body: html`${totals(report.stores, last?.at)}${storesSection(report.stores)}
      ${configPart('Configured limits', owner?.storage || owner?.runLog ? { storage: owner.storage, runLog: owner.runLog } : undefined, 'No storage setting in the owner config; every store keeps its default limit.')}`,
    };
  },
};

function totals(stores: StoreUsage[], prunedAt: string | undefined): Html {
  const used = stores.reduce((sum, store) => sum + store.bytes, 0);
  return stats([
    ['On disk', bytesText(used)],
    ['Over the limit', stores.filter(overLimit).length],
    ['Last prune', prunedAt ? time(prunedAt) : 'none recorded'],
  ]);
}

function storesSection(stores: StoreUsage[]): Html {
  return section(
    'Stores',
    table({
      caption: 'Stores',
      head: ['Store', 'Path', 'Used', 'Limit', 'Status'],
      rows: stores.map((store) => [
        store.store,
        html`<code>${store.path}</code>`,
        bytesText(store.bytes),
        store.maxBytes === null ? '-' : bytesText(store.maxBytes),
        badge(overLimit(store) ? 'over' : 'ok'),
      ]),
      none: 'No store.',
    }),
  );
}
