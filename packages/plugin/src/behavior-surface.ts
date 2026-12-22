import { tolvaMetricsTool } from './code-metrics.ts';
import type { Ecosystem } from './ecosystem.ts';
import { isGenerated, isTestFile } from './source-files.ts';
import type { ToolRequirement, ToolSource } from './tools.ts';

/** One file's entry points and test names, as `tolva-metrics behavior` reads them. */
export interface BehaviorFile {
  path: string;
  language: string;
  entries?: BehaviorEntry[];
  tests?: BehaviorTest[];
}

/** A way in from outside the code: a CLI command or flag, or an HTTP route. */
export interface BehaviorEntry {
  kind: 'command' | 'flag' | 'route';
  /** `deploy`, `--force`, `GET /users/:id`. */
  name: string;
  /** The library the file declares it with (`commander`, `clap`, `fastapi`). */
  framework: string;
  line: number;
}

/** A test case, named as the metrics report names it (`suite > case`, `test_x`). */
export interface BehaviorTest {
  name: string;
  line: number;
}

/** The engine's behavior report over one tree: the files it read, and those it could not. */
export interface BehaviorSurface {
  files: BehaviorFile[];
  /** Files of a supported language it could not read or parse without errors: not compared. */
  unmeasured: string[];
}

/** tolva-metrics' entry points and test names over the checkout. */
export const behaviorSurfaceTool: ToolRequirement = {
  ...tolvaMetricsTool,
  run: ['behavior', '--root', '{root}'],
};

/** The engine's behavior report; a schema it does not know is an error. */
export function parseBehaviorSurface(text: string): BehaviorSurface {
  const report = JSON.parse(text) as { schema?: unknown } & Partial<BehaviorSurface>;
  if (report.schema !== schema)
    throw new Error(`tolva-metrics behavior schema ${String(report.schema)} is not ${schema}`);
  return { files: report.files ?? [], unmeasured: report.unmeasured ?? [] };
}

/**
 * The behavior of the non-generated files at the tools' tree: entry points of product files, tests
 * of every file; throws when the engine fails as a whole.
 */
export async function behaviorSurfaceAt(
  tools: ToolSource,
  ecosystems: readonly Ecosystem[] = [],
): Promise<BehaviorSurface> {
  const read = parseBehaviorSurface((await tools.run(behaviorSurfaceTool)).stdout);
  const kept = (path: string) => !isGenerated(path, ecosystems);
  const files = read.files.filter(({ path }) => kept(path)).map(productEntries);
  return { files, unmeasured: read.unmeasured.filter(kept) };
}

/** A test file's routes and commands are fixtures, not entry points. */
function productEntries(file: BehaviorFile): BehaviorFile {
  return isTestFile(file.path) ? { ...file, entries: [] } : file;
}

const schema = 1;
