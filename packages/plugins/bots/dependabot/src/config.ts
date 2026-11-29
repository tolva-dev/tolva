import type { FileSystem, UpdateBotConfig, UpdateCoverage } from '@tolva/plugin';
import { isSeq, parse, parseDocument } from 'yaml';

const dependabotPath = '.github/dependabot.yml';
const alternatePath = '.github/dependabot.yaml';

/** `.github/dependabot.yml` (or `.yaml`): the package ecosystems it lists, and adding one. */
export const dependabotConfig: UpdateBotConfig = {
  name: 'Dependabot',
  covers: async (fs) => {
    const text = (await read(fs)).find((content) => content !== undefined);
    return text === undefined ? undefined : coverageOf(text);
  },
  add: async (fs, ecosystem) => {
    const [yml, yaml] = await read(fs);
    const path = yml === undefined && yaml !== undefined ? alternatePath : dependabotPath;
    return [{ path, content: withEcosystem(yml ?? yaml, ecosystem) }];
  },
};

function read(fs: FileSystem): Promise<(string | undefined)[]> {
  return Promise.all([fs.read(dependabotPath), fs.read(alternatePath)]);
}

/** An unreadable file covers nothing; its location stays the canonical path. */
function coverageOf(text: string): UpdateCoverage {
  return { path: dependabotPath, ecosystems: ecosystemsOf(text) };
}

function ecosystemsOf(text: string): string[] {
  try {
    const updates =
      (parse(text) as { updates?: { 'package-ecosystem'?: unknown }[] } | null)?.updates ?? [];
    return updates.flatMap((update) => {
      const ecosystem = update['package-ecosystem'];
      return typeof ecosystem === 'string' ? [ecosystem] : [];
    });
  } catch {
    return [];
  }
}

function withEcosystem(existing: string | undefined, ecosystem: string): string {
  const document = parseDocument(existing ?? 'version: 2\nupdates: []\n');
  const entry = {
    'package-ecosystem': ecosystem,
    directory: '/',
    schedule: { interval: 'weekly' },
  };
  const updates = document.get('updates');
  if (isSeq(updates)) updates.add(document.createNode(entry));
  else document.set('updates', document.createNode([entry]));
  if (isSeq(document.get('updates'))) (document.get('updates') as { flow?: boolean }).flow = false;
  return String(document);
}
