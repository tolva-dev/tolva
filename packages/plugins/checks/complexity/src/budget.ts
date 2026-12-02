import { signalOf, type Rule } from '@tolva/core';

const defaults = { maxCcn: 15, maxLength: 80, maxNesting: 4 };

/** A function a budget rule reports; `path` is relative to the repository root. */
export interface ReportedFunction {
  path: string;
  name: string;
  startLine: number;
  endLine: number;
}

/** The budget `key` from the module config, or its default when it is not a positive number. */
export function limitOf(config: unknown, key: keyof typeof defaults): number {
  const value = (config as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'number' && value > 0 ? value : defaults[key];
}

export function defaultOf(key: keyof typeof defaults): number {
  return defaults[key];
}

/** A signal on one function, fingerprinted by its path and name. */
export function functionSignal(rule: Rule, fn: ReportedFunction, message: string, value: object) {
  return signalOf(rule, 'complexity', {
    target: { kind: 'function', id: `${fn.path}#${fn.name}` },
    location: { path: fn.path, startLine: fn.startLine, endLine: fn.endLine },
    message: `${fn.name}: ${message}`,
    value: { function: fn.name, ...value },
    key: [fn.path, fn.name],
    fixable: 'agent',
  });
}
