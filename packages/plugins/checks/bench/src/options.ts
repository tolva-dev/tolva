const defaults = { threshold: 10, noise: 2 };

export type Option = keyof typeof defaults;

/** The option `key` from the module config, or its default when it is not a positive number. */
export function optionOf(config: unknown, key: Option): number {
  const value = (config as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'number' && value > 0 ? value : defaults[key];
}

export function defaultOf(key: Option): number {
  return defaults[key];
}
