import { pluginCategories, type PluginCategory } from './contract.ts';

type Kind = 'string' | 'function' | 'array' | 'object';

interface Shape {
  noun: string;
  members: Record<string, Kind>;
}

/** Problems that keep a loaded value from being used as a plugin, empty when it is one. */
export function pluginIssues(value: unknown): string[] {
  const plugin = value as Record<string, unknown> | undefined;
  if (!plugin || typeof plugin.name !== 'string' || plugin.name === '')
    return ['it does not export a plugin with a name'];
  const name = plugin.name;
  const present = pluginCategories.filter((category) => plugin[category] !== undefined);
  if (present.length === 0) return [`${name} contributes nothing; give it modules or another part`];
  return [
    ...present.flatMap((category) => categoryIssues(name, category, plugin[category])),
    ...namespaceIssues(name, 'events', plugin.events),
    ...namespaceIssues(name, 'topics', plugin.topics),
  ];
}

const shapes: Record<PluginCategory, Shape> = {
  modules: {
    noun: 'module',
    members: { appliesTo: 'function', providers: 'array', rules: 'array' },
  },
  forges: { noun: 'forge', members: { matches: 'function', open: 'function' } },
  ci: { noun: 'CI provider', members: { detect: 'function' } },
  agents: { noun: 'agent', members: { command: 'string', create: 'function' } },
  reviewers: { noun: 'reviewer', members: { read: 'function' } },
  bots: { noun: 'update bot', members: { owns: 'function' } },
  ecosystems: { noun: 'ecosystem', members: {} },
  reports: {
    noun: 'report format',
    members: { artifact: 'string', sniff: 'function', parse: 'function' },
  },
  notifiers: { noun: 'notifier', members: { send: 'function' } },
  events: { noun: 'event kind', members: { payload: 'object' } },
  topics: {
    noun: 'decision topic',
    members: { options: 'array', answeredBy: 'string', default: 'object' },
  },
  asks: { noun: 'asker', members: { topic: 'string', ask: 'function' } },
  releaseRegistries: { noun: 'release registry', members: { latest: 'function' } },
  workTypes: { noun: 'work type', members: { summary: 'string' } },
  taskKinds: { noun: 'task kind', members: { mode: 'string', intents: 'array' } },
  recipes: { noun: 'recipe', members: { workTypes: 'array', steps: 'array' } },
  producers: { noun: 'producer', members: { side: 'string', artifact: 'object' } },
};

function categoryIssues(name: string, category: PluginCategory, entries: unknown): string[] {
  if (!Array.isArray(entries)) return [`${name} ${category} is not an array`];
  const { noun, members } = shapes[category];
  const needs = listOf(['id', ...Object.keys(members)]);
  const malformed = entries.flatMap((entry: { id?: unknown } | undefined, index) =>
    isEntry(entry, members) ? [] : [`${name} ${noun} ${entry?.id || index} needs ${needs}`],
  );
  const repeated = duplicateIds(entries).map(
    (id) => `${name} has two ${category} with the id ${id}`,
  );
  return [...malformed, ...repeated];
}

/** An event kind or topic is `<plugin>:<name>`, so it never shadows one of tolva's own. */
function namespaceIssues(name: string, category: 'events' | 'topics', entries: unknown): string[] {
  if (!Array.isArray(entries)) return [];
  const { noun, part, pattern } = namespaces[category];
  return entries
    .map((entry: { id?: unknown } | undefined) => entry?.id)
    .filter((id) => typeof id === 'string' && id !== '' && !pattern.test(id))
    .map((id) => `${name} ${noun} ${String(id)} is not named <plugin>:<${part}>`);
}

/** A topic id also goes into decision markers and fingerprints, so it keeps to their characters. */
const namespaces = {
  events: { noun: 'event kind', part: 'kind', pattern: /^[^:\s]+:[^:\s]+$/ },
  topics: { noun: 'decision topic', part: 'topic', pattern: /^[\w.@-]+:[\w.@-]+$/ },
};

function isEntry(entry: unknown, members: Shape['members']): boolean {
  const record = entry as Record<string, unknown> | undefined;
  if (typeof record?.id !== 'string' || record.id === '') return false;
  return Object.entries(members).every(([key, kind]) => kindOf(record[key]) === kind);
}

function kindOf(value: unknown): string {
  return Array.isArray(value) ? 'array' : typeof value;
}

function duplicateIds(entries: readonly { id?: unknown }[]): string[] {
  const ids = entries
    .map((entry) => entry?.id)
    .filter((id): id is string => typeof id === 'string');
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}

function listOf(words: string[]): string {
  if (words.length < 3) return words.join(' and ');
  return `${words.slice(0, -1).join(', ')}, and ${words.at(-1)}`;
}
