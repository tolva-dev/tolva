import {
  declaredChecks,
  unselectedReason,
  type RuntimeMethodConfig,
  type SelectableMethod,
  type Origin,
} from '@tolva/core';

/** A method's declared checks, and why they do not run for this change when they do not. */
export interface MethodSelection<T> {
  declared: readonly T[];
  /** The checks to run: all declared, or none when the origin is not selected. */
  run: readonly T[];
  skipped?: string;
}

/** The checks of `method` that run for a change of `origin`. */
export function selectMethod<T>(
  method: SelectableMethod,
  origin: Origin,
  config: RuntimeMethodConfig<T> | undefined,
): MethodSelection<T> {
  const declared = declaredChecks(config);
  const skipped = declared.length > 0 ? unselectedReason(method, origin, config) : undefined;
  return skipped ? { declared, run: [], skipped } : { declared, run: declared };
}
