import type { Ecosystem, FileSystem, RepoFacts, RuntimeHints } from '@tolva/core';
import { stringify } from 'yaml';

/** What `verify.runtime` the repository's files suggest; nothing in it is run here. */
export interface RuntimeSuggestion {
  setup?: string;
  smoke: { name: string; run: string }[];
}

/** Every ecosystem's hints, merged: setups chained in order, smoke checks, and start with health. */
export async function suggestRuntime(
  fs: FileSystem,
  facts: RepoFacts,
  ecosystems: readonly Ecosystem[],
): Promise<RuntimeSuggestion> {
  const hinters = ecosystems.flatMap((ecosystem) => ecosystem.runtimeHints ?? []);
  const hints = await Promise.all(hinters.map(async (hinter) => hinter.hints(fs, facts)));
  const setups = [...new Set(hints.flatMap((hint) => hint.setup ?? []))];
  const smoke = [...hints.flatMap((hint) => hint.smoke ?? []), ...served(hints)];
  return { ...(setups.length > 0 && { setup: setups.join(' && ') }), smoke };
}

/** The suggestion as commented-out config, with why it is not enabled and what to fill in. */
export function runtimeLines({ setup, smoke }: RuntimeSuggestion): string[] {
  const runtime = { ...(setup && { setup }), ...(smoke.length > 0 && { smoke }) };
  const body = stringify({ verify: { runtime } }).trimEnd().split('\n');
  const guidance = [
    ...(setup ? [] : ['#     # setup: a command installing dependencies, without their scripts']),
    ...(smoke.length > 0 ? [] : ['#     # smoke: [{ name: cli help, run: <an entry point> }]']),
  ];
  const lines = Object.keys(runtime).length > 0 ? body.map((line) => `# ${line}`) : emptyBody;
  return [...preamble, ...lines, ...guidance];
}

const preamble = [
  '',
  '# Runtime verification: commands `stage:verify` runs against every pull request head.',
  "# Suggested from the repository's files and left commented out on purpose: they execute the",
  "# repository's own code on the machine or CI that verifies. Read them before enabling them;",
  '# run locally, they also need `runtime.local: true` in the owner config.',
];

const emptyBody = ['# verify:', '#   runtime:'];

function served(hints: RuntimeHints[]): RuntimeSuggestion['smoke'] {
  const start = hints.find((hint) => hint.start)?.start;
  const health = hints.find((hint) => hint.health)?.health;
  return start && health
    ? [{ name: 'start and health', run: `${start} & sleep 5; ${health}` }]
    : [];
}
