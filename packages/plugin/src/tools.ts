import type { PackageReleaseLookup } from './package-releases.ts';

/** How tolva launches a tool that is not installed, when the owner allows fetching (`tools.fetch`). */
export type ToolLauncher = 'binary' | 'npx' | 'uvx';

/**
 * A local analysis tool a module runs, at one exact version. tolva runs an installed executable
 * whose version output names `version`, or fetches the pinned package through its launcher when the
 * owner opted in; never anything from the repository under review.
 */
export interface ToolRequirement {
  /** The executable, such as `lizard` or `osv-scanner`. */
  name: string;
  /** An exact version, such as `1.26.1`; ranges are not accepted. */
  version: string;
  launcher: ToolLauncher;
  /** The package its launcher fetches, when it differs from `name`. */
  package?: string;
  /**
   * Where new versions are published, so the pin can be kept current: required for `binary` tools,
   * the package in the registry of the tool's launcher when omitted.
   */
  releases?: ToolReleases;
  /**
   * The crate in tolva's own repository the tool is built from, such as `crates/tolva-metrics`,
   * for tolva's engine: its pin follows the crate's version there instead of a release registry.
   */
  builtFrom?: string;
  /**
   * Builds of a `binary` tool published as npm packages that tolva finds next to itself: one per
   * platform, run before an executable on the PATH, and a WebAssembly build run after it.
   */
  prebuilt?: ToolPrebuilt;
  /**
   * Arguments: `{root}` is a checkout of the commit, `{output}` a directory for files it writes,
   * `{input}` a directory holding `files`. A tool that reads history takes `{repository}`, the
   * repository whose objects it reads, and `{revision}`, the commit; it gets no checkout, and its
   * runs are cached by the commit instead of the tree.
   */
  run: string[];
  /** Files tolva writes to `{input}` before the run, by path relative to it: a generated config. */
  files?: Readonly<Record<string, string>>;
  /**
   * Where the tool starts: the `{output}` directory when omitted; `root` starts it in the checkout,
   * for a tool that finds its project from the working directory (golangci-lint through `go list`).
   * Only for `binary` tools, since a launcher would read the repository's `.npmrc` or `uv.toml`.
   */
  cwd?: 'root';
  /** Environment variables every run of the tool sets, such as `GOTOOLCHAIN=local`. */
  env?: Readonly<Record<string, string>>;
  /**
   * Environment variables set when the owner has not allowed fetching (`tools.fetch`), so the
   * tool downloads nothing itself either: `GOPROXY=off`.
   */
  offlineEnv?: Readonly<Record<string, string>>;
  /**
   * What this invocation gives when a tool has several that resolve apart, such as `hotspots
   * (history)`: repo:doctor names it when it cannot run while another invocation of the tool can.
   */
  feature?: string;
  /** Arguments that print the version; `--version` when omitted. */
  versionArgs?: string[];
  timeoutMs?: number;
  /** How long a cached run stays valid, for tools that read external data; cached runs never expire when omitted. */
  cacheTtlMs?: number;
}

/**
 * The npm packages a tool's builds ship in. Each package's `package.json` has the tool's version and
 * a `tolvaTool` entry naming its file and the file's SHA-256 (`{ "file": "bin/x", "sha256": "…" }`).
 */
export interface ToolPrebuilt {
  /**
   * The package of each platform, by `<platform>-<arch>`, with the C library on Linux:
   * `linux-x64-gnu`, `linux-arm64-musl`, `darwin-arm64`, `win32-x64`.
   */
  platforms: Readonly<Record<string, string>>;
  /** The package of a `wasm32-wasip1` build, run through `node:wasi` where no platform package is. */
  wasm?: string;
}

/** Where a tool's releases are listed: a registry a plugin contributes, by id, and the name there. */
export interface ToolReleases {
  /** The id of a `ReleaseRegistry`, such as `npm`. */
  registry: string;
  name: string;
}

/** What a tool printed and wrote; checkout paths are rewritten relative to the repository root. */
export interface ToolOutput {
  exitCode: number;
  stdout: string;
  /** What it logged when it exited non-zero, for the reason a provider gives. */
  stderr?: string;
  /** Files written under `{output}`, by path relative to it. */
  files: ReadonlyMap<string, string>;
}

/** Runs the tools modules declare in `requires.tools`, at the commit being checked. */
export interface ToolSource {
  /** Why the tool cannot run here, or undefined when it can. */
  missing(tool: ToolRequirement): Promise<string | undefined>;
  /** Runs the tool, or a cached run of it on the same tree; throws when it times out or cannot start. */
  run(tool: ToolRequirement): Promise<ToolOutput>;
  /** Release dates of registry packages, cached; absent where the runner has no registry access. */
  releases?: PackageReleaseLookup;
  /** Why `releases` is absent, as an owner config that turns registry lookups off. */
  releasesOff?: string;
}

export const noTools: ToolSource = {
  missing: async () => 'no tool runner',
  run: async (tool) => {
    throw new Error(`${tool.name} cannot run without a tool runner`);
  },
};

/** `name version`, as tool runs and missing-tool reasons name a tool. */
export function toolLabel(tool: ToolRequirement): string {
  return `${tool.name} ${tool.version}`;
}
