import {
  failure,
  publishedDiff,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { buildFindings, packageFiles } from './nupkg.ts';
import { nuspecNotes } from './nuspec.ts';

const flatContainer = 'https://api.nuget.org/v3-flatcontainer';

/** Both versions' nuspec and the diff of their `.nupkg` files from nuget.org's flat container. */
export async function nugetUpstream(
  update: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const [before, after] = await Promise.all(
    [update.from, update.to].map((version) => nuspecOf(update.name, version, tools)),
  );
  const notes = nuspecNotes(before, after);
  try {
    const urls = { from: nupkgUrl(update.name, update.from), to: nupkgUrl(update.name, update.to) };
    const { diff, added } = await publishedDiff(tools, urls, packageFiles);
    return { diff, notes, findings: buildFindings(update.name, added) };
  } catch (error) {
    return { diff: failure('nupkg download', error), notes, findings: [] };
  }
}

function packagePath(name: string, version: string): string {
  return [name, version].map((part) => encodeURIComponent(part.toLowerCase())).join('/');
}

function nupkgUrl(name: string, version: string): string {
  const [id, lower] = [name, version].map((part) => encodeURIComponent(part.toLowerCase()));
  return `${flatContainer}/${packagePath(name, version)}/${id}.${lower}.nupkg`;
}

function nuspecOf(name: string, version: string, tools: UpstreamTools) {
  const id = encodeURIComponent(name.toLowerCase());
  return tools
    .fetch(`${flatContainer}/${packagePath(name, version)}/${id}.nuspec`)
    .then((bytes) => new TextDecoder().decode(bytes))
    .catch(() => undefined);
}
