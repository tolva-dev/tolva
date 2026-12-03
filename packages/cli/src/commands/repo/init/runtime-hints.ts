import type {
  CheckedSetup,
  Ecosystem,
  FileSystem,
  RepoFacts,
  RuntimeHints,
  SuggestedSmokeCheck,
} from '@tolva/core';
import { stringify } from 'yaml';

/** What `verify.runtime` the repository's files suggest; nothing in it is run here. */
export interface RuntimeSuggestion {
  setup?: string;
  smoke: SuggestedSmokeCheck[];
  /** What an agent investigation added rather than the files: `setup` and smoke check names. */
  investigated?: string[];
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

/** The files' suggestion, with the investigated setup when files have none and new smoke checks. */
export function withInvestigation(
  declared: RuntimeSuggestion,
  found: CheckedSetup,
): RuntimeSuggestion {
  const setup = declared.setup ? undefined : found.setup;
  const runs = new Set(declared.smoke.map((check) => check.run));
  const smoke = found.smoke.filter((check) => !runs.has(check.run));
  const investigated = [...(setup ? ['setup'] : []), ...smoke.map((check) => check.name)];
  return {
    ...declared,
    ...(setup && { setup }),
    smoke: [...declared.smoke, ...smoke],
    ...(investigated.length > 0 && { investigated }),
  };
}

/**
 * The suggestion as commented-out config, with why it is not enabled and what to fill in; a key in
 * `enabled` is one the owner has uncommented already, so it gets no placeholder.
 */
export function runtimeLines(
  { setup, smoke, investigated }: RuntimeSuggestion,
  enabled: readonly ('setup' | 'smoke')[] = [],
): string[] {
  const runtime = { ...(setup && { setup }), ...(smoke.length > 0 && { smoke }) };
  const body = stringify({ verify: { runtime } }).trimEnd().split('\n');
  const filled = new Set([...enabled, ...Object.keys(runtime)]);
  const guidance = placeholders.filter(([key]) => !filled.has(key)).map(([, line]) => line);
  const lines = Object.keys(runtime).length > 0 ? body.map((line) => `# ${line}`) : emptyBody;
  return [...preamble, ...investigatedLines(investigated), ...lines, ...guidance];
}

function investigatedLines(investigated: string[] | undefined): string[] {
  if (!investigated) return [];
  const names = investigated.map((name) => (name === 'setup' ? name : `smoke "${name}"`));
  return [
    `# Found by an agent reading the code rather than declared in files: ${names.join(', ')}.`,
  ];
}

/** The first line of the suggestion block, which `repo:init --update` finds it by. */
export const runtimePreamble =
  '# Runtime verification: commands `stage:verify` runs against every pull request head.';

const placeholders = [
  ['setup', '#     # setup: a command installing dependencies, without their scripts'],
  ['smoke', '#     # smoke: [{ name: cli help, run: <an entry point> }]'],
] as const;

const preamble = [
  '',
  runtimePreamble,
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
