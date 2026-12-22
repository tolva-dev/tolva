import { CliError } from '@tolva/runtime/cli/errors.ts';

/** The start of a read's window as an ISO time: `--since`, else `days` before `now`. */
export function windowStart(value: unknown, now: Date, days: number): string {
  if (typeof value !== 'string') return new Date(now.getTime() - days * 86_400_000).toISOString();
  if (Number.isNaN(Date.parse(value))) throw new CliError(`--since is not a date: ${value}`);
  return new Date(value).toISOString();
}
