import type { FileSystem, LineFinding, Provider, Severity, ToolRequirement } from '@tolva/plugin';
import { zizmorIgnores } from './ignores.ts';
import { anchoredRoutes, routeText, type RouteSegment } from './zizmor-route.ts';

/** One zizmor finding at its primary location; `route` is its place in the YAML, such as `jobs.test.steps[0]`. */
export interface ZizmorFinding extends LineFinding {
  route: string;
  segments: RouteSegment[];
  confidence: string;
}

/** A finding with `anchor`, its route with steps named by what they are rather than by position. */
export type AnchoredZizmorFinding = ZizmorFinding & { anchor: string };

/**
 * zizmor at a pinned version from PyPI. `--offline` keeps it to the audits that need no network or
 * token; it reads the workflows, actions, and a `zizmor.yml` the repository may have, and runs
 * nothing from them.
 */
export const zizmorTool: ToolRequirement = {
  name: 'zizmor',
  version: '1.33.1',
  launcher: 'uvx',
  run: ['--format', 'json', '--offline', '--no-progress', '--no-exit-codes', '{root}'],
};

const severities: Record<string, Severity> = { High: 'high', Medium: 'medium' };

/** zizmor's security findings over the workflows and actions of the commit. */
export const zizmor: Provider<AnchoredZizmorFinding[]> = {
  id: 'zizmor',
  requires: { tools: [zizmorTool] },
  run: async ({ tools, fs }) => {
    const output = await tools.run(await configured(fs));
    if (output.exitCode !== 0) throw new Error(`zizmor exited with ${output.exitCode}`);
    return anchoredRoutes(parseZizmorJson(output.stdout), fs);
  },
};

/**
 * zizmor with the repository's `zizmor.yml` passed by path: it discovers one only in a checkout
 * with a `.git` directory, which the tool runner's checkout does not have.
 */
async function configured(fs: FileSystem): Promise<ToolRequirement> {
  const texts = await Promise.all(zizmorIgnores.paths.map((path) => fs.read(path)));
  const config = zizmorIgnores.paths.find((_, index) => texts[index] !== undefined);
  if (config === undefined) return zizmorTool;
  const flags = zizmorTool.run.slice(0, -1);
  return { ...zizmorTool, run: [...flags, '--config', `{root}/${config}`, '{root}'] };
}

/** The findings of `zizmor --format json` (v1) that point at a file of the repository. */
export function parseZizmorJson(text: string): ZizmorFinding[] {
  const records = JSON.parse(text) as ZizmorRecord[];
  return records.flatMap((record) => {
    const primary = record.locations.find((each) => each.symbolic.kind === 'Primary');
    const path = primary?.symbolic.key.Local?.verbatim_path;
    return primary && path ? [findingOf(record, primary, path)] : [];
  });
}

function findingOf(record: ZizmorRecord, primary: ZizmorLocation, path: string): ZizmorFinding {
  const segments = segmentsOf(primary.symbolic.route.route);
  return {
    path,
    line: primary.concrete.location.start_point.row + 1,
    code: record.ident,
    message: `${record.desc}: ${primary.symbolic.annotation}`,
    severity: severities[record.determinations.severity] ?? 'low',
    route: routeText(segments),
    segments,
    confidence: record.determinations.confidence.toLowerCase(),
  };
}

function segmentsOf(steps: { Key?: string; Index?: number }[]): RouteSegment[] {
  return steps.map((step) => step.Index ?? step.Key ?? '');
}

interface ZizmorRecord {
  ident: string;
  desc: string;
  determinations: { severity: string; confidence: string };
  locations: ZizmorLocation[];
}

interface ZizmorLocation {
  symbolic: {
    key: { Local?: { verbatim_path: string } };
    annotation: string;
    route: { route: { Key?: string; Index?: number }[] };
    kind: string;
  };
  concrete: { location: { start_point: { row: number } } };
}
