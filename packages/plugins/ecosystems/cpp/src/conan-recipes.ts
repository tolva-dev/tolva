import type { UpstreamTools } from '@tolva/plugin';
import { parse } from 'yaml';

/** One version's source in a recipe's conandata.yml. */
export interface Source {
  url: string;
  sha256?: string;
}

interface Config {
  versions?: Record<string, { folder?: string }>;
}

interface ConanData {
  sources?: Record<string, { url?: string | string[]; sha256?: string }>;
  patches?: Record<string, unknown[]>;
}

const recipes = 'https://raw.githubusercontent.com/conan-io/conan-center-index/master/recipes';

/** Both versions' first source URL and digest from the recipe in conan-center-index, with notes on the recipe. */
export async function recipeSources(
  name: string,
  [from, to]: [string, string],
  tools: UpstreamTools,
): Promise<{ sources: [Source, Source]; notes: string[] }> {
  const config = await yamlAt<Config>(`${recipes}/${encodeURIComponent(name)}/config.yml`, tools);
  const folders = [folderOf(config, from), folderOf(config, to)] as const;
  const [before, after] = await Promise.all(
    folders.map((folder) => conanData(name, folder, tools)),
  );
  const sources: [Source, Source] = [sourceOf(before, from), sourceOf(after, to)];
  return { sources, notes: recipeNotes(folders, after?.patches?.[to]) };
}

async function yamlAt<T>(url: string, tools: UpstreamTools): Promise<T> {
  return parse(new TextDecoder().decode(await tools.fetch(url))) as T;
}

function folderOf(config: Config, version: string): string {
  const folder = config.versions?.[version]?.folder;
  if (!folder) throw new Error(`no recipe for version ${version}`);
  return folder;
}

function conanData(name: string, folder: string, tools: UpstreamTools) {
  return yamlAt<ConanData>(
    `${recipes}/${encodeURIComponent(name)}/${encodeURIComponent(folder)}/conandata.yml`,
    tools,
  );
}

function sourceOf(data: ConanData | undefined, version: string): Source {
  const source = data?.sources?.[version];
  const url = [source?.url ?? []].flat()[0];
  if (!url) throw new Error(`no source for version ${version}`);
  return { url, ...(source?.sha256 && { sha256: source.sha256 }) };
}

function recipeNotes(
  [before, after]: readonly [string, string],
  patches: unknown[] | undefined,
): string[] {
  return [
    ...(before !== after ? [`recipe folder: ${before} -> ${after}`] : []),
    ...(patches?.length
      ? [`the recipe applies ${patches.length} patches to the new version's source`]
      : []),
  ];
}
