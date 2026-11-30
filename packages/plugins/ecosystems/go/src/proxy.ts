import {
  failure,
  fetchJson,
  publishedDiff,
  unzip,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

export interface ModuleInfo {
  Version: string;
  Time?: string;
  Origin?: { VCS?: string; URL?: string; Ref?: string; Hash?: string };
}

const proxy = 'https://proxy.golang.org';

/** The module proxy's info for the new version and the diff of both versions' module zips. */
export async function proxyUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const info = await fetchJson<ModuleInfo>(tools, versionUrl(name, to, 'info')).catch(
    () => undefined,
  );
  const notes = info ? infoNotes(info) : ['module proxy info lookup failed'];
  try {
    const zips = { from: versionUrl(name, from, 'zip'), to: versionUrl(name, to, 'zip') };
    const { diff } = await publishedDiff(tools, zips, (zip) => withoutModulePrefix(unzip(zip)));
    return { diff, notes, findings: [] };
  } catch (error) {
    return { diff: failure('module download', error), notes, findings: [] };
  }
}

/** A module path or version as the proxy protocol escapes it: `A` → `!a`. */
export function escaped(text: string): string {
  return text.replace(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);
}

function versionUrl(path: string, version: string, kind: 'info' | 'zip'): string {
  return `${proxy}/${escaped(path)}/@v/${escaped(version)}.${kind}`;
}

function withoutModulePrefix(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  return new Map([...files].map(([path, data]) => [path.replace(/^[^@]*@[^/]*\//, ''), data]));
}

function infoNotes({ Time, Origin }: ModuleInfo): string[] {
  const source = Origin?.URL
    ? [`source: ${Origin.URL}${Origin.Hash ? ` at ${Origin.Hash}` : ''}`]
    : [];
  return [...(Time ? [`published ${Time}`] : []), ...source];
}
