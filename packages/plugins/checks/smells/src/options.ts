const defaults = { maxFunctions: 50, maxExports: 30, maxFlagParams: 2, maxTestLength: 100 };

export type Limit = keyof typeof defaults;

/** The limit `key` from the module config, or its default when it is not a positive number. */
export function limitOf(config: unknown, key: Limit): number {
  const value = (config as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'number' && value > 0 ? value : defaults[key];
}

export function defaultOf(key: Limit): number {
  return defaults[key];
}
