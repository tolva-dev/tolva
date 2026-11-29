import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

export interface Commit {
  hash: string;
  subject: string;
}

const header = [
  '# Changelog',
  '',
  'All notable changes to this project are documented in this file. The format is based on',
  '[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to',
  '[Semantic Versioning](https://semver.org/spec/v2.0.0.html).',
  '',
].join('\n');

const groups: [string, (subject: string) => boolean][] = [
  ['💥 Breaking changes', (subject) => /^\w+(\(.+\))?!:/.test(subject)],
  ['✨ Features', (subject) => /^feat(\(.+\))?:/.test(subject)],
  ['🐛 Bug fixes', (subject) => /^fix(\(.+\))?:/.test(subject)],
  ['📝 Other changes', () => true],
];

/** The section for one release: commits grouped by their Conventional Commits type, with links. */
export function section(
  version: string,
  date: string,
  commits: Commit[],
  repositoryUrl: string,
): string {
  const relevant = commits.filter((commit) => !commit.subject.startsWith('chore(release):'));
  const assigned = new Set<Commit>();
  const blocks = groups.flatMap(([title, matches]) => {
    const picked = relevant.filter((commit) => !assigned.has(commit) && matches(commit.subject));
    picked.forEach((commit) => assigned.add(commit));
    const lines = picked.map(
      (c) => `- ${c.subject} ([${c.hash.slice(0, 7)}](${repositoryUrl}/commit/${c.hash}))`,
    );
    return lines.length > 0 ? [`### ${title}`, '', ...lines, ''] : [];
  });
  return [
    `## [${version}] - ${date}`,
    '',
    ...(blocks.length > 0 ? blocks : ['- No notable changes', '']),
  ].join('\n');
}

/** The changelog with the new section first, keeping earlier releases. */
export function prepend(existing: string | undefined, newSection: string): string {
  const releases = existing?.slice(existing.indexOf('\n## ') + 1) ?? '';
  return `${header}\n${newSection}\n${existing?.includes('\n## ') ? releases : ''}`.replace(
    /\n{3,}/g,
    '\n\n',
  );
}

function commitsSince(tag: string | undefined): Commit[] {
  const range = tag ? [`${tag}..HEAD`] : ['HEAD'];
  return execFileSync('git', ['log', '--no-merges', '--format=%H%x09%s', ...range], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash = '', ...subject] = line.split('\t');
      return { hash, subject: subject.join('\t') };
    });
}

function latestTag(): string | undefined {
  try {
    return execFileSync('git', ['describe', '--tags', '--abbrev=0', '--match', 'v*'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return undefined;
  }
}

if (import.meta.main) {
  const [version = '', notesPath = 'release-notes.md'] = process.argv.slice(2);
  const repositoryUrl = `https://github.com/${process.env.GITHUB_REPOSITORY ?? 'tolva-dev/tolva'}`;
  const newSection = section(
    version,
    new Date().toISOString().slice(0, 10),
    commitsSince(latestTag()),
    repositoryUrl,
  );
  const existing = (() => {
    try {
      return readFileSync('CHANGELOG.md', 'utf8');
    } catch {
      return undefined;
    }
  })();
  writeFileSync('CHANGELOG.md', prepend(existing, newSection));
  writeFileSync(notesPath, newSection.split('\n').slice(2).join('\n'));
}
