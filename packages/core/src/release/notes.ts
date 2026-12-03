import { agentText } from '../outbound/agent-text.ts';
import { conventional } from './version.ts';

/** One merged pull request a release ships, as code collected it. */
export interface ReleaseEntry {
  pull: number;
  title: string;
  url: string;
  section: ReleaseSection;
}

export type ReleaseSection = 'Breaking changes' | 'Features' | 'Fixes' | 'Other changes';

/** The prose a `draft-release-notes` call wrote, already shaped per field. */
export interface ReleaseProse {
  summary: string;
  lines: readonly { pull: number; text: string }[];
}

const sections: readonly ReleaseSection[] = [
  'Breaking changes',
  'Features',
  'Fixes',
  'Other changes',
];

/** Pure: a merged pull request as an entry, in the section its conventional title names. */
export function releaseEntry(
  pull: { number: number; title: string; url: string },
  breaking: boolean,
): ReleaseEntry {
  const title = agentText(pull.title, 'line');
  return { pull: pull.number, title, url: pull.url, section: sectionOf(title, breaking) };
}

/**
 * Pure: the release notes: the summary, then one line per entry in its section, each linked to
 * its pull request. The prose line for a pull request replaces its title; a prose line for a
 * pull request code did not collect is dropped, so no line goes unlinked.
 */
export function releaseNotes(entries: readonly ReleaseEntry[], prose?: ReleaseProse): string {
  const lines = new Map(prose?.lines.map((line) => [line.pull, line.text]));
  const body = sections.flatMap((section) =>
    sectionLines(
      section,
      entries.filter((entry) => entry.section === section),
      lines,
    ),
  );
  return [...(prose?.summary ? [prose.summary, ''] : []), ...body].join('\n').trim();
}

/** Pure: the changelog with the release's notes first, under its heading and after a title. */
export function withChangelog(existing: string | undefined, heading: string, notes: string) {
  const section = `## ${heading}\n\n${notes}\n`;
  if (existing === undefined) return `# Changelog\n\n${section}`;
  const title = /^# .*\n+/.exec(existing)?.[0] ?? '';
  return `${title}${section}\n${existing.slice(title.length)}`;
}

/** Pure: the notes under a version's heading in a changelog; undefined when it has none. */
export function changelogSection(text: string | undefined, version: string): string | undefined {
  const lines = (text ?? '').split('\n');
  const heading = `## ${version}`;
  const start = lines.findIndex((line) => line === heading || line.startsWith(`${heading} `));
  if (start < 0) return undefined;
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join('\n')
    .trim();
}

function sectionLines(
  section: ReleaseSection,
  entries: readonly ReleaseEntry[],
  prose: ReadonlyMap<number, string>,
): string[] {
  if (entries.length === 0) return [];
  const line = (entry: ReleaseEntry) =>
    `- ${prose.get(entry.pull) || entry.title} ([#${entry.pull}](${entry.url}))`;
  return [`### ${section}`, '', ...entries.map(line), ''];
}

function sectionOf(title: string, breaking: boolean): ReleaseSection {
  const commit = conventional(title);
  if (breaking || commit.breaking) return 'Breaking changes';
  if (commit.type === 'feat') return 'Features';
  return commit.type === 'fix' || commit.type === 'security' ? 'Fixes' : 'Other changes';
}
