import { z } from 'zod';

/** The stores tolva keeps on the owner's machine that pruning shrinks. */
export const prunedStores = ['tools', 'releases', 'recordings', 'clones', 'temp'] as const;

export type PrunedStore = (typeof prunedStores)[number];

/** The repository an event about the machine as a whole names, such as `storage/pruned`. */
export const machineRepo = '*';

/** `storage/pruned`: what one prune removed from each store, by the daemon or `operate:prune`. */
export const storagePrunedPayload = z.object({
  by: z.enum(['daemon', 'command']),
  stores: z.array(
    z.object({
      store: z.enum(prunedStores),
      removed: z.int().nonnegative(),
      bytes: z.number().nonnegative(),
    }),
  ),
});

export type StoragePruned = z.infer<typeof storagePrunedPayload>;
