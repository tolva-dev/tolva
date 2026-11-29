import type { DependencyFacts } from './facts.ts';

export function dependencyPrompt(facts: DependencyFacts[], releaseNotes: string): string {
  return [
    'You are reviewing a dependency update for this repository (the current directory, at the pull',
    'request head). Judge the update itself: what changed in the dependency, and whether it affects',
    'how this repository uses it.',
    '',
    ...facts.flatMap(section),
    'Release notes and changelog from the pull request:',
    releaseNotes.slice(0, 20_000) || '(none)',
    '',
    'Report findings only for: breaking or behavior changes that affect the usage listed above (use',
    'the usage path and line), code in the new version that is suspicious or not explained by the',
    'release notes, such as network access, credential or environment reads, obfuscation, or install',
    'hooks (use path "upstream:<file in the package>"), and changes the release notes hide or',
    'understate. Do not report ordinary improvements.',
    'Reply with only a JSON object:',
    '{"summary":"...","risk":{"level":"low","riskiest":[{"path":"...","why":"..."}]},',
    ' "findings":[{"path":"src/a.ts","line":1,"severity":"high","title":"...","reasoning":"..."}]}',
  ].join('\n');
}

export function upstreamContext(facts: DependencyFacts[]): string {
  return facts
    .map((f) => `# ${f.update.name} ${f.update.from} -> ${f.update.to}\n${f.upstreamDiff}`)
    .join('\n\n');
}

function section({ update, upstreamDiff, notes, usage }: DependencyFacts): string[] {
  return [
    `## ${update.name} (${update.ecosystem}) ${update.from} -> ${update.to}`,
    ...notes.map((note) => `- ${note}`),
    'Used here:',
    ...(usage.length > 0 ? usage.map((line) => `  ${line}`) : ['  (no direct references found)']),
    'Diff between the published versions:',
    '```diff',
    upstreamDiff,
    '```',
    '',
  ];
}
