import { defaultBenchLimits, type BenchLimits } from '@tolva/core';

/** The limits from the module config, each its default unless a positive number. */
export function limitsOf(config: unknown): BenchLimits {
  const section = config as Record<string, unknown> | undefined;
  const option = (key: keyof BenchLimits) => {
    const value = section?.[key];
    return typeof value === 'number' && value > 0 ? value : defaultBenchLimits[key];
  };
  return { threshold: option('threshold'), noise: option('noise') };
}
