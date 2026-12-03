import { CliError } from '../../../runtime/cli/errors.ts';
import type { Loop } from './pass.ts';

const knownLoops: Loop[] = [
  'record',
  'review',
  'revise',
  'land',
  'learn',
  'improve',
  'decisions',
  'triage',
  'build',
  'cases',
  'promote',
  'release',
];
const defaultLoops: Loop[] = ['record', 'review', 'revise', 'land'];

export function parsePositive(name: string, value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1)
    throw new CliError(`--${name} must be a positive integer`);
  return number;
}

export function parseSeconds(name: string, value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0)
    throw new CliError(`--${name} must be a number of seconds, 0 or more`);
  return number;
}

export function parseLoops(value: unknown): Loop[] {
  const loops = (typeof value === 'string' ? value : defaultLoops.join(','))
    .split(',')
    .map((loop) => loop.trim());
  const unknown = loops.filter((loop) => !knownLoops.includes(loop as Loop));
  if (unknown.length > 0)
    throw new CliError(`unknown loops: ${unknown.join(', ')}; use ${knownLoops.join(', ')}`);
  return loops as Loop[];
}
