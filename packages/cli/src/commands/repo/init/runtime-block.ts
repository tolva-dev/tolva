import type { SuggestedSmokeCheck } from '@tolva/core';
import { parse } from 'yaml';
import { runtimePreamble } from './runtime-hints.ts';

/** The `verify.runtime` setup and smoke checks one side of the config holds. */
export interface RuntimeEntries {
  setup?: string;
  smoke: SuggestedSmokeCheck[];
  investigated?: string[];
}

/** Where tolva's commented-out suggestion sits: from its preamble to the next blank line. */
export interface RuntimeBlock {
  start: number;
  end: number;
}

/** The suggestion block in the config's lines, or undefined when the owner removed it. */
export function runtimeBlock(lines: readonly string[]): RuntimeBlock | undefined {
  const start = lines.indexOf(runtimePreamble);
  if (start < 0) return undefined;
  const blank = lines.findIndex((line, index) => index > start && line.trim() === '');
  return { start, end: blank < 0 ? lines.length : blank };
}

/** What the owner enabled: the uncommented `verify.runtime` of the whole config. */
export function enabledRuntime(config: string): RuntimeEntries {
  return entriesOf(parse(config));
}

/** What the commented-out block suggests today, read back from its comment lines. */
export function commentedRuntime(lines: readonly string[]): RuntimeEntries {
  const comments = lines.filter((line) => /^#( |$)/.test(line)).map((line) => line.slice(2));
  const body = comments.slice(comments.indexOf('verify:'));
  const entries = body.length > 0 ? entriesOf(parse(body.join('\n'))) : { smoke: [] };
  const investigated = lines.flatMap(investigatedNames);
  return investigated.length > 0 ? { ...entries, investigated } : entries;
}

function entriesOf(document: unknown): RuntimeEntries {
  const runtime = record(record(record(document)?.verify)?.runtime);
  const setup = typeof runtime?.setup === 'string' ? runtime.setup : undefined;
  const smoke = Array.isArray(runtime?.smoke) ? runtime.smoke.flatMap(smokeCheckOf) : [];
  return { ...(setup && { setup }), smoke };
}

function smokeCheckOf(entry: unknown): SuggestedSmokeCheck[] {
  const check = record(entry);
  if (typeof check?.run !== 'string') return [];
  const name = typeof check.name === 'string' ? check.name : check.run;
  const stdout = record(check.expect)?.stdout;
  return [{ name, run: check.run, ...(typeof stdout === 'string' && { expect: { stdout } }) }];
}

function investigatedNames(line: string): string[] {
  const [, names] = /^# Found by an agent [^:]*: (.*)\.$/.exec(line) ?? [];
  return names ? names.split(', ').map((name) => name.replace(/^smoke "(.*)"$/, '$1')) : [];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}
