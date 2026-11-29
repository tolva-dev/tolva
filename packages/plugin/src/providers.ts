import type { FileSystem } from './contract.ts';

/**
 * A forge tolva talks to. `Repo`, `Credential`, and `Forge` are the host's types (`@tolva/forge`);
 * this package stays dependency-free, so a plugin names them when it implements the contract.
 */
export interface ForgeProvider<Repo = unknown, Credential = unknown, Forge = unknown> {
  id: string;
  /** Parses an origin URL into the repository it names, or nothing when it is not this forge's. */
  matches(remote: string): Repo | undefined;
  open(repo: Repo, credential: Credential): Forge;
}

/** A CI service; it starts with detection and grows artifacts, events, and recipes. */
export interface CiProvider {
  id: string;
  detect(fs: FileSystem): Promise<boolean>;
}

/** A coding agent that runs the agent contract; `create` returns the host's `Agent`. */
export interface AgentRunner<Agent = unknown> {
  id: string;
  /** Must be on the PATH for the agent to be picked. */
  command: string;
  /** Prefixes of the agent's own login and configuration variables, such as `ANTHROPIC_`. */
  envPrefixes?: readonly string[];
  /** `env` is the agent environment: no forge credentials, only this runner's own prefixes. */
  create(env: Record<string, string>): Agent;
}

/** A reviewer outside tolva whose review of a head tolva reads as findings. */
export interface ExternalReviewer<Forge = unknown, Outcome = unknown> {
  id: string;
  read(forge: Forge, pull: number, head: string): Promise<Outcome | 'waiting'>;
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
}

/** The language-specific parts of one ecosystem; the parts arrive as they move out of tolva's tables. */
export interface Ecosystem {
  id: string;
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
}
