import { tolvaMetricsTool } from './code-metrics.ts';
import type { Ecosystem } from './ecosystem.ts';
import { isGenerated, isTestFile } from './source-files.ts';
import type { ToolRequirement, ToolSource } from './tools.ts';

/** One file's named functions and methods outside other functions, as `tolva-metrics api` reads them. */
export interface ApiFile {
  path: string;
  language: string;
  signatures: ApiSignature[];
  /** The files of the repository it exports again (`pub use`, `export … from`, `__init__.py` imports). */
  reexports?: string[];
  /** The names it exports again, `*` for a glob (`export *`, `pub use a::*`, `import *`). */
  reexported?: ApiReexport[];
}

export interface ApiReexport {
  /** The name importers see: the alias where one is written. */
  name: string;
  /** Of the statement. */
  line: number;
}

/** The engine's API report over one tree: the files it read, and those it could not. */
export interface ApiSurface {
  files: ApiFile[];
  /** Files of a supported language it could not read or parse without errors: not compared. */
  unmeasured: string[];
}

export interface ApiSignature {
  /** Qualified by the declarations around it (`Cart.add`). */
  name: string;
  kind: 'function' | 'method';
  line: number;
  /** Part of the file's public interface, as its language marks it. */
  exported: boolean;
  /** The visibility as written (`pub(crate)`, `protected`); absent when none is. */
  visibility?: string;
  params: ApiParam[];
  /** The declared return type as written. */
  returns?: string;
}

export interface ApiParam {
  name: string;
  /** The type annotation as written. */
  type?: string;
  optional: boolean;
  rest: boolean;
}

/** tolva-metrics' signatures over the checkout. */
export const apiSurfaceTool: ToolRequirement = {
  ...tolvaMetricsTool,
  run: ['api', '--root', '{root}'],
};

/** The engine's API report; a schema it does not know is an error. */
export function parseApiSurface(text: string): ApiSurface {
  const report = JSON.parse(text) as { schema?: unknown; files?: ApiFile[]; unmeasured?: string[] };
  if (report.schema !== schema)
    throw new Error(`tolva-metrics api schema ${String(report.schema)} is not ${schema}`);
  return { files: report.files ?? [], unmeasured: report.unmeasured ?? [] };
}

/**
 * The signatures of non-test, non-generated files at the tools' tree, and the files of those the
 * engine could not read; throws when the engine fails as a whole.
 */
export async function apiSurfaceAt(
  tools: ToolSource,
  ecosystems: readonly Ecosystem[] = [],
): Promise<ApiSurface> {
  const { files, unmeasured } = parseApiSurface((await tools.run(apiSurfaceTool)).stdout);
  const kept = (path: string) => !isTestFile(path) && !isGenerated(path, ecosystems);
  return { files: files.filter(({ path }) => kept(path)), unmeasured: unmeasured.filter(kept) };
}

const schema = 1;
