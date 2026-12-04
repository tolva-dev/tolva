import {
  failure,
  fetchJson,
  treeDiff,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { manifestPorts } from './vcpkg-manifest.ts';

/** `versions/baseline.json` of the vcpkg registry: each port's version at a commit. */
export interface VcpkgBaseline {
  default: Record<string, { baseline: string; 'port-version'?: number }>;
}

const registry = 'https://raw.githubusercontent.com/microsoft/vcpkg';
const maxPorts = 10;
const portFiles = ['portfile.cmake', 'vcpkg.json'];

/** The manifest's ports whose version the new baseline changes, and the diff of their port files. */
export async function vcpkgUpstream(
  { from, to, path }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const ports = manifestPorts(await tools.read?.(path));
    const baselines = await Promise.all([baselineAt(from, tools), baselineAt(to, tools)]);
    const moved = ports.filter(
      (port) => versionIn(baselines[0], port) !== versionIn(baselines[1], port),
    );
    const diffed = moved.slice(0, maxPorts);
    const [before, after] = await Promise.all([
      portTree(from, diffed, tools),
      portTree(to, diffed, tools),
    ]);
    return {
      diff: treeDiff(before, after),
      notes: portNotes(ports, moved, baselines),
      findings: [],
    };
  } catch (error) {
    return { diff: failure('vcpkg baseline lookup', error), notes: [], findings: [] };
  }
}

function baselineAt(commit: string, tools: UpstreamTools) {
  return fetchJson<VcpkgBaseline>(
    tools,
    `${registry}/${encodeURIComponent(commit)}/versions/baseline.json`,
  );
}

function versionIn(baseline: VcpkgBaseline, port: string): string {
  const entry = baseline.default[port];
  if (!entry) return 'absent';
  return entry['port-version'] ? `${entry.baseline}#${entry['port-version']}` : entry.baseline;
}

/** The files vcpkg runs and reads to install each port, by `<port>/<file>`; a missing file is left out. */
async function portTree(commit: string, ports: string[], tools: UpstreamTools) {
  const paths = ports.flatMap((port) => portFiles.map((file) => `${port}/${file}`));
  const fetched = await Promise.all(
    paths.map((each) =>
      tools.fetch(`${registry}/${encodeURIComponent(commit)}/ports/${each}`).catch(() => undefined),
    ),
  );
  return new Map(
    paths.flatMap((each, index) => (fetched[index] ? [[each, fetched[index]] as const] : [])),
  );
}

function portNotes(
  ports: string[],
  moved: string[],
  [before, after]: [VcpkgBaseline, VcpkgBaseline],
): string[] {
  if (ports.length === 0) return ['no ports read from the manifest'];
  const changes = moved.map(
    (port) => `${port}: ${versionIn(before, port)} -> ${versionIn(after, port)}`,
  );
  const more =
    moved.length > maxPorts
      ? [`port files of ${moved.length - maxPorts} more ports are not diffed`]
      : [];
  return [...(changes.length > 0 ? changes : ['no port of the manifest changes version']), ...more];
}
