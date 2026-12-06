import { z } from 'zod';

export const severities = ['low', 'medium', 'high'] as const;
export const fixabilities = ['deterministic', 'agent', 'none'] as const;

export const location = z.object({
  path: z.string(),
  startLine: z.int().positive().optional(),
  endLine: z.int().positive().optional(),
});

export const signal = z.object({
  rule: z.string(),
  module: z.string(),
  severity: z.enum(severities),
  target: z.object({ kind: z.string(), id: z.string() }),
  location: location.nullable(),
  message: z.string(),
  value: z.record(z.string(), z.unknown()),
  fingerprint: z.string(),
  fixable: z.enum(fixabilities),
});

export type Location = z.infer<typeof location>;
export type Signal = z.infer<typeof signal>;

/** The file a signal is about: its location, or a `file` target; undefined for anything else. */
export function signalPath(signal: Signal): string | undefined {
  return signal.location?.path ?? (signal.target.kind === 'file' ? signal.target.id : undefined);
}

/** Signals in file and line order, for rules without a metric. */
export function sortSignals(signals: Signal[]): Signal[] {
  const key = (signal: Signal) =>
    [
      signal.location?.path ?? '',
      String(signal.location?.startLine ?? 0).padStart(8, '0'),
      signal.fingerprint,
    ].join('\u0000');
  return signals.toSorted((a, b) => key(a).localeCompare(key(b)));
}
