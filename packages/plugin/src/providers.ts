import type { AppSetup } from './app-setup.ts';
import type { ArtifactSource, FileEdit, FileSystem } from './contract.ts';
import type { DependencyUpdateReader } from './dependency-updates.ts';
import type { Agent } from './agent.ts';
import type { Forge, ForgeView } from './forge/forge.ts';
import type { Credential as HostCredential } from './forge/identity.ts';
import type { RepoRef } from './forge/repo.ts';
import type { ForgeSite } from './forge/web.ts';
import type { WebhookIntake } from './forge/webhook.ts';
import type { ReviewOutcome } from './review.ts';

/** A forge tolva talks to: which origin URLs it owns, whose credential it acts with, its client. */
export interface ForgeProvider<Repo = RepoRef, Credential = HostCredential, Client = Forge> {
  id: string;
  /** Parses an origin URL into the repository it names, or nothing when it is not this forge's. */
  matches(remote: string): Repo | undefined;
  /** Who tolva acts as on the repository, from the environment and the owner config. */
  credential?(repo: Repo, sources: CredentialSources): Promise<Credential>;
  /** The person's own credential, for answers to decisions; never an app identity. */
  personCredential?(repo: Repo, sources: CredentialSources): Promise<Credential>;
  open(repo: Repo, credential: Credential): Client;
  /** How the forge shows the repository on the web, from its remote alone: no credential, no call. */
  site?(repo: Repo): ForgeSite;
  /** Where the daemon clones an `owner/name` repository from. */
  cloneUrl?(slug: string): string;
  /** Registering tolva's app, for forges that act as an app when one is configured. */
  appSetup?: AppSetup;
  /** Prefixes of the variables its credentials are read from, which no agent environment carries. */
  credentialEnvPrefixes?: readonly string[];
  /** The forge's webhooks, which the daemon takes with `--webhook` besides polling. */
  webhook?: WebhookIntake;
}

/** What a forge reads its credential from; the host runs commands and reads files for it. */
export interface CredentialSources {
  env: Record<string, string | undefined>;
  home: string;
  /** The owner config's `forges.<id>` section, or the deprecated top-level section named after the id. */
  settings: unknown;
  readFile(path: string): Promise<string>;
  run(command: string, args: string[]): Promise<string>;
}

/** A CI service: whether a repository uses it, what a run of it is about, and its tolva workflow. */
export interface CiProvider {
  id: string;
  /** Feeds `RepoFacts.ci` with this provider's id. */
  detect(fs: FileSystem): Promise<boolean>;
  /** For `--ci`: the run this process is part of, when it runs in this CI. */
  event?(env: CiEnv): Promise<CiEvent | undefined>;
  /** Writes the job summary, when this CI has one and the process runs in it. */
  summary?(env: CiEnv, markdown: string): Promise<void>;
  /** The workflow `tolva init` proposes in this CI's syntax. */
  workflow?: CiWorkflow;
  /** Readers of the dependency updates in this CI's configuration, for the dependency review. */
  dependencyUpdates?: DependencyUpdateReader[];
  /** The CI contract artifacts this CI uploaded for a commit. */
  artifacts?(context: CiArtifactContext): ArtifactSource;
  /** Whether a run of this CI for the commit has not finished, so its artifacts may still come. */
  running?(context: CiArtifactContext): Promise<boolean>;
  /** What to add to the repository's own configuration to publish the artifacts, without a workflow. */
  artifactSetup?: CiArtifactSetup;
  /**
   * The full logs of this CI's jobs behind the failing checks on a commit, as the CI keeps them;
   * the host redacts and caps them before anything reads them.
   */
  failedLogs?(context: CiLogContext): Promise<CiJobLog[]>;
}

/** What a CI reads the logs of a commit's failing checks with. */
export interface CiLogContext extends CiArtifactContext {
  /** The names of the failing checks on the commit. */
  checks: readonly string[];
}

/** One failing job's log, named after the check it reports as. */
export interface CiJobLog {
  check: string;
  /** The CI's id of the job. */
  job: string;
  url?: string;
  /** The steps that failed, with their 1-based line range in `text` where the CI marks it. */
  steps: CiLogStep[];
  text: string;
}

export interface CiLogStep {
  name: string;
  lines?: { start: number; end: number };
}

export interface CiArtifactSetup {
  /** The configuration file the snippet goes into. */
  path: string;
  /** Configuration in this CI's syntax that stores the reports under the contract's names. */
  snippet: string;
}

export type CiEnv = Record<string, string | undefined>;

/** What a CI reads a commit's artifacts with; credentials stay inside the provider. */
export interface CiArtifactContext {
  /** The commit whose artifacts are read. */
  sha: string;
  /** The origin URL, for a CI that names projects after the forge repository. */
  remote: string | undefined;
  /** Authenticated reads of the forge's API, for a CI the forge hosts. */
  forge: ForgeApi | undefined;
  env: CiEnv;
  /** The owner config's `ci:` section named after the provider's id, such as `ci.circleci`. */
  settings: unknown;
  /** Replaces the global fetch, for recorded responses. */
  fetch?: typeof fetch;
}

/** Authenticated GETs of the forge's own API, relative to the repository; never a write. */
export interface ForgeApi {
  /** The forge provider's id. */
  forge: string;
  json<T>(path: string): Promise<T>;
  bytes(path: string): Promise<Uint8Array>;
}

export interface CiEvent {
  /** The pull request the run is for, if any. */
  pull?: number;
}

export interface CiWorkflow {
  /** Where the workflow is written. */
  path: string;
  /** References the workflow itself uses; init pins them before rendering. */
  uses: string[];
  /** Pins known without a lookup, by reference. */
  pins: Record<string, string>;
  /**
   * The package a reference is published as, by reference: init pins it to the registry's latest
   * version when the forge cannot resolve the reference's release (another forge hosts it).
   */
  packages?: Record<string, PublishedPackage>;
  /** How the workflow posts as the forge app: what else it uses, and the secrets it reads. */
  app?: { uses: string[]; secrets: WorkflowSecret[] };
  /** What the owner sets up in the CI before the workflow runs, as Markdown lines for init's body. */
  setup?: string[];
  render(input: WorkflowInput): string;
}

/** A package in a registry an ecosystem's `releaseHistories` reads, such as `npm`. */
export interface PublishedPackage {
  registry: string;
  name: string;
}

export interface WorkflowSecret {
  name: string;
  /** What the owner stores in it. */
  value: string;
}

export interface WorkflowInput {
  defaultBranch: string;
  /** Pinned references by name; a missing one could not be resolved. */
  pins: ReadonlyMap<string, string>;
  /** The steps that test the repository's ecosystem, rendered with the same pins. */
  recipe?: WorkflowRecipe;
  /** Post as the forge app through `CiWorkflow.app` instead of the CI's own token. */
  app?: boolean;
}

export interface WorkflowRecipe {
  id: string;
  steps: string[];
  /** Report paths the steps write. */
  reports: { lcov?: string; junit?: string };
  /** Replaces the language-neutral SBOM step when it cannot read this ecosystem's licenses. */
  licenses?: LicenseListing;
  /** The runtime whose image runs the steps, for a CI without setup actions. */
  runtime?: CiRuntime;
}

/** A language runtime that runs a recipe's commands in its own image instead of setup actions. */
export interface CiRuntime {
  /** The runtime, as `node`, `go`, or `python`; a CI picks its image by this name. */
  name: string;
  /** Shell commands that stand for the recipe's setup actions in that image, run first. */
  setup: string[];
}

/** Steps that write a license listing of the installed packages; the gate action keeps it as the SBOM. */
export interface LicenseListing {
  steps: string[];
  /** The file the steps write, in a `tolva-sbom` report format. */
  path: string;
}

/** A coding agent that runs the agent contract; `create` returns the `Agent` tolva prompts. */
export interface AgentRunner<Runner = Agent> {
  id: string;
  /** Must be on the PATH for the agent to be picked. */
  command: string;
  /** Prefixes of the agent's own login and configuration variables, such as `ANTHROPIC_`. */
  envPrefixes?: readonly string[];
  /**
   * `env` is the agent environment: no forge credentials, only this runner's own prefixes.
   * `options.model`, when set, is the model the runner asks its command for.
   */
  create(env: Record<string, string>, options?: AgentRunnerOptions): Runner;
}

/** How a recipe configured the runner for a task kind (`recipes.<workType>.agents`). */
export interface AgentRunnerOptions {
  model?: string | undefined;
}

/** A reviewer outside tolva whose review of a head tolva reads as findings. */
export interface ExternalReviewer<View = ForgeView, Outcome = ReviewOutcome> {
  id: string;
  read(forge: View, pull: number, head: string): Promise<Outcome | 'waiting'>;
}

export interface BotPullRequest {
  author: string;
  headRef: string;
  body: string;
}

/** How a bot is asked to rebase its pull request: a comment, or an edit of the body. */
export interface RebaseRequest {
  kind: 'comment' | 'body';
  body: string;
  reason: string;
}

/** A dependency update bot; the pull requests it owns have the dependency origin. */
export interface UpdateBot {
  id: string;
  owns(pull: Pick<BotPullRequest, 'author' | 'headRef'>): boolean;
  rebase?(pull: BotPullRequest): RebaseRequest | undefined;
  /** Its configuration file, read by `repository/uncovered-ecosystem`. */
  config?: UpdateBotConfig;
}

/** The update ecosystems a bot's configuration watches: all of them, or the listed ones. */
export type UpdateCoverage = 'all' | { path: string; ecosystems: string[] };

export interface UpdateBotConfig {
  /** The bot's name in messages, as `Dependabot`. */
  name: string;
  /** What its configuration watches, or nothing when the repository has none. */
  covers(fs: FileSystem): Promise<UpdateCoverage | undefined>;
  /** Adds one update ecosystem to its configuration, creating the file when there is none. */
  add?(fs: FileSystem, ecosystem: string): Promise<FileEdit[]>;
}

/** A file format one CI contract artifact may arrive in; `Record` is that artifact's normalized shape. */
export interface ReportFormat<Record = unknown> {
  id: string;
  /** The CI contract artifact it reads, such as `tolva-coverage`. */
  artifact: string;
  /** Whether a file of the artifact is in this format, by its path and content. */
  sniff(path: string, text: string): boolean;
  /** The records of one file; a throw counts as none. */
  parse(text: string): Record[];
  /** Writes records as one file, for the format other formats of the artifact convert into. */
  write?(records: Record[]): string;
}
