/** Whether imports needed only for type checking count as edges: `ignore` (default) or `include`. */
export type TypeOnlyEdges = 'ignore' | 'include';

/** `modules.architecture.typeOnlyEdges`; anything but `include` ignores them. */
export function typeOnlyEdges(config: unknown): TypeOnlyEdges {
  const options = config as { typeOnlyEdges?: unknown } | undefined;
  return options?.typeOnlyEdges === 'include' ? 'include' : 'ignore';
}
