import { capAnnotations, checkRunAsStatus, type Write } from '@tolva/core';
import type { Forge } from '@tolva/forge';

/**
 * The write as this forge can take it: a check run becomes a commit status when the identity may
 * not post check runs, and keeps no more annotations than the forge takes.
 */
export function adaptWrite(write: Write, forge: Forge | undefined): Write {
  if (write.kind !== 'check-run') return write;
  if (!forge?.setCheckRun) return checkRunAsStatus(write);
  return capAnnotations(write, forge.limits.annotations);
}
