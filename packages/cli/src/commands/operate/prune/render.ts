import { bytesText } from '../../../runtime/storage/usage.ts';
import type { PruneView } from './index.ts';

/** One line per store that lost something, then the total. */
export function renderPrune({ dryRun, stores }: PruneView): string {
  const touched = stores.filter((each) => each.removed.length > 0);
  const verb = dryRun ? 'Would remove' : 'Removed';
  if (touched.length === 0) return 'Nothing to prune';
  const total = touched.reduce((sum, each) => sum + each.bytes, 0);
  const lines = touched.map(
    (each) => `  ${each.store}: ${each.removed.length} (${bytesText(each.bytes)})`,
  );
  return [`${verb} ${bytesText(total)}:`, ...lines].join('\n');
}
