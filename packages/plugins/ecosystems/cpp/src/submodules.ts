import {
  failure,
  treeDiff,
  untarGz,
  withoutTopDirectory,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

/** The URL `.gitmodules` gives the submodule at `path`. */
export function submoduleUrl(gitmodules: string, path: string): string | undefined {
  return gitmodules
    .split(/^\s*\[submodule\b/m)
    .map((section) => ({
      path: /^\s*path\s*=\s*(.+?)\s*$/m.exec(section)?.[1],
      url: /^\s*url\s*=\s*(.+?)\s*$/m.exec(section)?.[1],
    }))
    .find((section) => section.path === path)?.url;
}

/** The diff of the submodule's two commits from their GitHub archives, unpacked and never built. */
export async function submoduleUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const url = submoduleUrl((await tools.read?.('.gitmodules')) ?? '', name);
  const slug = url && githubSlug(url);
  if (!slug)
    return {
      diff: `only submodules hosted on GitHub are compared (${url ?? 'no URL in .gitmodules'})`,
      notes: [],
      findings: [],
    };
  try {
    const unpack = async (commit: string) =>
      withoutTopDirectory(
        untarGz(await tools.fetch(`https://github.com/${slug}/archive/${commit}.tar.gz`)),
      );
    const [before, after] = await Promise.all([unpack(from), unpack(to)]);
    return { diff: treeDiff(before, after), notes: [`submodule of ${slug}`], findings: [] };
  } catch (error) {
    return { diff: failure('submodule archive download', error), notes: [], findings: [] };
  }
}

function githubSlug(url: string): string | undefined {
  return /^(?:https:\/\/|git@|ssh:\/\/git@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(
    url,
  )?.[1];
}
