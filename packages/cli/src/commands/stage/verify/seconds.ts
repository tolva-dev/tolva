import { CliError } from '../../../runtime/cli/errors.ts';

/** A seconds option's value, or `fallback` when it is not given. */
export function secondsOption(value: unknown, name: string, fallback: number): number {
  if (value === undefined) return fallback;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0)
    throw new CliError(`${name} must be a number of seconds`);
  return seconds;
}
