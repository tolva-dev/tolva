import { agentText, type FileSystem, type RepoFacts } from '@tolva/core';
import type { RuntimeSuggestion } from './runtime-hints.ts';

/** What tolva knows of the repository without an agent, for the facts section. */
export interface KnowledgeFacts {
  facts: RepoFacts;
  /** Committed paths at the default branch commit. */
  paths: string[];
  runtime: RuntimeSuggestion;
}

/** The facts read from the default branch: every committed path and the detected facts. */
export async function knowledgeFacts(
  fs: FileSystem,
  facts: RepoFacts,
  runtime: RuntimeSuggestion,
): Promise<KnowledgeFacts> {
  const paths = await fs.glob('**');
  const named = paths.filter((path) => path.split('/').every((part) => part.length <= nameLimit));
  return { facts, paths: named, runtime };
}

/** Pure: the facts section's lines, each list capped so the section stays short. */
export function factsLines({ facts, paths, runtime }: KnowledgeFacts): string[] {
  return [
    '## Repository facts',
    '',
    'Detected by tolva from the files on the default branch.',
    '',
    `- Languages: ${listed(facts.languages)}`,
    `- Package managers: ${listed(facts.packageManagers)}`,
    `- Test runners: ${listed(facts.testRunners)}`,
    `- CI: ${listed(facts.ci)}`,
    '',
    ...commandLines(runtime),
    ...layoutLines(paths),
  ];
}

/** Model text clipped to `limit` characters, the last one an ellipsis when cut. */
export function clip(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

function commandLines({ setup, smoke, investigated = [] }: RuntimeSuggestion): string[] {
  const named = smoke.filter((check) => check.run.length <= commandLimit).slice(0, smokeLimit);
  const checks = named.map(
    (check) =>
      `- ${clip(agentText(check.name, 'line'), 80)}: ${code(check.run)}${found(investigated, check.name)}`,
  );
  const install = setup && setup.length <= commandLimit ? [`- Setup: ${code(setup)}`] : [];
  const lines = [...install.map((line) => `${line}${found(investigated, 'setup')}`), ...checks];
  if (lines.length === 0) return [];
  return [
    '### Commands',
    '',
    'Suggested, commented out, in `.tolva/config.yml`.',
    '',
    ...lines,
    '',
  ];
}

function layoutLines(paths: readonly string[]): string[] {
  const roots = paths.filter((path) => !path.includes('/'));
  const directories = [
    ...new Set(paths.flatMap((path) => path.split('/').slice(0, -1).slice(0, 1))),
  ];
  const shown = directories.slice(0, directoryLimit).map((name) => directoryLine(name, paths));
  const more = directories.length - shown.length;
  const lines = [
    ...(roots.length > 0 ? [`- Root files: ${names(roots.map(code), 12)}`] : []),
    ...shown,
    ...(more > 0 ? [`- ${more} more directories`] : []),
  ];
  return lines.length > 0 ? ['### Layout', '', ...lines] : [];
}

function directoryLine(name: string, paths: readonly string[]): string {
  const inside = paths.filter((path) => path.startsWith(`${name}/`));
  const children = inside.flatMap((path) => path.split('/').slice(1, -1).slice(0, 1));
  const subdirectories = [...new Set(children)].map((child) => code(`${child}/`));
  const listing = subdirectories.length > 0 ? `: ${names(subdirectories, 6)}` : '';
  return `- ${code(`${name}/`)} (${inside.length} files)${listing}`;
}

function names(items: readonly string[], limit: number): string {
  const more = items.length - limit;
  return [...items.slice(0, limit), ...(more > 0 ? [`${more} more`] : [])].join(', ');
}

function found(investigated: readonly string[], name: string): string {
  return investigated.includes(name) ? ' (found by an agent reading the code)' : '';
}

function listed(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : 'none detected';
}

/** A code span that holds any backticks in the text. */
function code(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const padded = longest > 0 ? ` ${text} ` : text;
  return `${fence}${padded}${fence}`;
}

const commandLimit = 300;
const nameLimit = 40;
const smokeLimit = 8;
const directoryLimit = 12;
