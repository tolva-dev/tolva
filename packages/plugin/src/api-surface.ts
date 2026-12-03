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

/** The files of the engine's API report; a schema it does not know is an error. */
export function parseApiSurface(text: string): ApiFile[] {
  const report = JSON.parse(text) as { schema?: unknown; files?: ApiFile[] };
  if (report.schema !== schema)
    throw new Error(`tolva-metrics api schema ${String(report.schema)} is not ${schema}`);
  return report.files ?? [];
}

/** The signatures of non-test, non-generated files at the tools' tree; throws when the engine fails. */
export async function apiSurfaceAt(
  tools: ToolSource,
  ecosystems: readonly Ecosystem[] = [],
): Promise<ApiFile[]> {
  const files = parseApiSurface((await tools.run(apiSurfaceTool)).stdout);
  return files.filter(({ path }) => !isTestFile(path) && !isGenerated(path, ecosystems));
}

const schema = 1;
