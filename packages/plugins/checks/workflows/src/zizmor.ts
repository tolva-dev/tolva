import type { LineFinding, Provider, Severity, ToolRequirement } from '@tolva/plugin';

/** One zizmor finding at its primary location; `route` is its place in the YAML, such as `jobs.test.steps[0]`. */
export interface ZizmorFinding extends LineFinding {
  route: string;
  confidence: string;
}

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
export const zizmor: Provider<ZizmorFinding[]> = {
  id: 'zizmor',
  requires: { tools: [zizmorTool] },
  run: async ({ tools }) => {
    const output = await tools.run(zizmorTool);
    if (output.exitCode !== 0) throw new Error(`zizmor exited with ${output.exitCode}`);
    return parseZizmorJson(output.stdout);
  },
};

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
  return {
    path,
    line: primary.concrete.location.start_point.row + 1,
    code: record.ident,
    message: `${record.desc}: ${primary.symbolic.annotation}`,
    severity: severities[record.determinations.severity] ?? 'low',
    route: routeOf(primary.symbolic.route.route),
    confidence: record.determinations.confidence.toLowerCase(),
  };
}

function routeOf(steps: { Key?: string; Index?: number }[]): string {
  return steps
    .map((step) => (step.Index === undefined ? `.${step.Key ?? ''}` : `[${step.Index}]`))
    .join('')
    .replace(/^\./, '');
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
