import type { FileSystem, RepoFacts, RuntimeHinter } from '@tolva/plugin';

/** The root package.json's install without scripts, its `bin` entries' `--help`, and `start`. */
export const packageJsonHints: RuntimeHinter = {
  id: 'package-json',
  async hints(fs, facts) {
    const manifest = parseManifest(await fs.read('package.json'));
    if (!manifest) return {};
    const runner = facts.packageManagers.find((id) => runners.includes(id)) ?? 'npm';
    const setup = await installCommand(fs, facts);
    return {
      ...(setup && { setup }),
      smoke: binEntries(manifest).map(([name, path]) => ({
        name: `${name} --help`,
        run: `node ${path} --help`,
      })),
      ...(typeof record(manifest.scripts).start === 'string' && { start: `${runner} start` }),
    };
  },
};

const runners = ['pnpm', 'npm', 'yarn'];
const plainWord = /^[\w./@-]+$/;

async function installCommand(fs: FileSystem, facts: RepoFacts): Promise<string | undefined> {
  const has = (id: string) => facts.packageManagers.includes(id);
  if (has('pnpm')) return 'pnpm install --frozen-lockfile --ignore-scripts';
  if (has('npm')) return 'npm ci --ignore-scripts';
  if (!has('yarn')) return undefined;
  return (await fs.read('.yarnrc.yml')) === undefined
    ? 'yarn install --frozen-lockfile --ignore-scripts'
    : 'yarn install --immutable --mode=skip-build';
}

function binEntries(manifest: Record<string, unknown>): [string, string][] {
  const { bin, name } = manifest;
  const entries: [string, unknown][] =
    typeof bin === 'string' && typeof name === 'string'
      ? [[name.replace(/^@[^/]+\//, ''), bin]]
      : Object.entries(record(bin));
  return entries
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .filter(([key, path]) => plainWord.test(key) && plainWord.test(path))
    .slice(0, 5);
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function parseManifest(text: string | undefined): Record<string, unknown> | undefined {
  try {
    return text === undefined ? undefined : record(JSON.parse(text));
  } catch {
    return undefined;
  }
}
