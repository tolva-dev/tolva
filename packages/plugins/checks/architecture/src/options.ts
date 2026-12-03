/** Whether imports needed only for type checking count as edges: `ignore` (default) or `include`. */
export type TypeOnlyEdges = 'ignore' | 'include';

/** `modules.architecture.typeOnlyEdges`; anything but `include` ignores them. */
export function typeOnlyEdges(config: unknown): TypeOnlyEdges {
  const options = config as { typeOnlyEdges?: unknown } | undefined;
  return options?.typeOnlyEdges === 'include' ? 'include' : 'ignore';
}

/** `modules.architecture.maxLcom4`, a positive whole number; unset or anything else is off. */
export function maxLcom4Of(config: unknown): number | undefined {
  const value = (config as { maxLcom4?: unknown } | undefined)?.maxLcom4;
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;
}
