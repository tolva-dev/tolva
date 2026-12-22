import { z } from 'zod';

/**
 * Why a daemon ended: drained on a signal, after `--once`, to restart on new code, on an error it
 * did not catch, or found dead by the next daemon (killed, out of memory, or the machine stopped).
 */
export const daemonExitReasons = ['signal', 'once', 'update', 'error', 'crashed'] as const;

export type DaemonExitReason = (typeof daemonExitReasons)[number];

/** A self-update the daemon made or tried: the commit or version it ran and the one it moved to. */
export const daemonUpdate = z.object({
  from: z.string(),
  to: z.string(),
  outcome: z.enum(['applied', 'failed']),
});

/** `daemon/exit`: one daemon process ended, and why; repository `*`, the machine. */
export const daemonExitPayload = z.object({
  reason: z.enum(daemonExitReasons),
  pid: z.int().nonnegative(),
  startedAt: z.string().optional(),
  /** The signal it drained on (`SIGTERM`), for `signal`. */
  signal: z.string().optional(),
  /** The error, for `error` and a failed update; never a secret, as the log line carries it too. */
  message: z.string().optional(),
  passes: z.int().nonnegative().optional(),
  update: daemonUpdate.optional(),
});

export type DaemonExit = z.infer<typeof daemonExitPayload>;
