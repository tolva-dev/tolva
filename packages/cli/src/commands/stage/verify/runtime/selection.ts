import {
  declaredChecks,
  unselectedReason,
  type RuntimeMethodConfig,
  type SelectableMethod,
  type SelectionChange,
} from '@tolva/core';

/** A method's declared checks, and why they do not run for this change when they do not. */
export interface MethodSelection<T> {
  declared: readonly T[];
  /** The checks to run: all declared, or none when the change is not selected. */
  run: readonly T[];
  skipped?: string;
}

/** The checks of `method` that run for `change`. */
export function selectMethod<T>(
  method: SelectableMethod,
  change: SelectionChange,
  config: RuntimeMethodConfig<T> | undefined,
): MethodSelection<T> {
  const declared = declaredChecks(config);
  const skipped = declared.length > 0 ? unselectedReason(method, change, config) : undefined;
  return skipped ? { declared, run: [], skipped } : { declared, run: declared };
}
