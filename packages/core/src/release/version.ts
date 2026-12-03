/** How far a release moves the version. */
export type ReleaseBump = 'major' | 'minor' | 'patch';

/** What the changes since the last release say about the next version. */
export interface BumpInputs {
  /** The commit messages on the default branch since the last release tag. */
  messages: readonly string[];
  /** Merged pull requests with a finding of a kind the policy calls breaking. */
  breaking: readonly number[];
  /** Dependencies that moved a major version since the last release. */
  dependencyMajors: readonly string[];
}

export interface BumpOutcome {
  bump: ReleaseBump;
  reasons: string[];
}

const order: readonly ReleaseBump[] = ['patch', 'minor', 'major'];

/**
 * Pure: the bump the changes call for: a breaking commit (`!` or `BREAKING CHANGE:`) or a breaking
 * finding is major, a `feat` commit or a dependency's major is minor, anything else is patch.
 */
export function bumpOf({ messages, breaking, dependencyMajors }: BumpInputs): BumpOutcome {
  const commits = messages.map(conventional);
  const reasons = [
    ...countReason(commits.filter((c) => c.breaking).length, 'major', 'breaking commit(s)'),
    ...breaking.map((pull) => ({ bump: 'major' as const, reason: `breaking finding on #${pull}` })),
    ...countReason(commits.filter((c) => c.type === 'feat').length, 'minor', 'feat commit(s)'),
    ...dependencyMajors.map((name) => ({ bump: 'minor' as const, reason: `${name} major` })),
  ];
  const bump = reasons.reduce<ReleaseBump>((top, each) => higher(top, each.bump), 'patch');
  return { bump, reasons: reasons.filter((each) => each.bump === bump).map((r) => r.reason) };
}

/** A commit message's conventional type and whether it says it breaks something. */
export function conventional(message: string): { type: string | undefined; breaking: boolean } {
  const head = /^(\w+)(?:\([^)]*\))?(!)?: /.exec(message);
  const footer = /^BREAKING[ -]CHANGE: /m.test(message);
  return { type: head?.[1]?.toLowerCase(), breaking: head?.[2] === '!' || footer };
}

/**
 * Pure: the version after `bump`, from `x.y.z` (a leading `v` and any pre-release dropped). Before
 * 1.0.0 a breaking change moves the minor version, as semver leaves 0.x unstable.
 */
export function nextVersion(current: string, bump: ReleaseBump): string | undefined {
  const parts = /^v?(\d+)\.(\d+)\.(\d+)/.exec(current)?.slice(1).map(Number);
  if (!parts) return undefined;
  const [major = 0, minor = 0, patch = 0] = parts;
  if (bump === 'major' && major > 0) return `${major + 1}.0.0`;
  if (bump !== 'patch') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Whether `version` already makes a breaking bump over the release tag `since` (any prefix): a new
 * major, or a new minor before 1.0.0. A first release, or a tag without a version, breaks nothing.
 */
export function bumpsBreaking(version: string, since: string | undefined): boolean {
  const [to, from] = [semver(version), since === undefined ? undefined : semver(since)];
  if (!to || !from) return true;
  const [[major = 0, minor = 0], [released = 0, releasedMinor = 0]] = [to, from];
  return major > released || (released === 0 && major === 0 && minor > releasedMinor);
}

/**
 * The major, minor, and patch of the `x.y.z` that starts at the first digit of `text` (after any tag
 * prefix), read without a regular expression, as tags are untrusted; the patch may run on into a
 * pre-release (`3-rc.1`).
 */
function semver(text: string): number[] | undefined {
  const start = [...text].findIndex(isDigit);
  if (start < 0) return undefined;
  const [major = '', minor = '', patch = ''] = text.slice(start).split('.', 3);
  const parts = [major, minor, leadingDigits(patch)];
  return parts.every((part) => part.length > 0 && [...part].every(isDigit))
    ? parts.map(Number)
    : undefined;
}

function leadingDigits(part: string): string {
  const end = [...part].findIndex((char) => !isDigit(char));
  return end < 0 ? part : part.slice(0, end);
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9';
}

/** Whether `text` is a plain semver version without a leading `v`. */
export function isVersion(text: string): boolean {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(text);
}

/** The next version and why: the owner's, else the bump of the last release's version. */
export interface VersionPlan {
  version: string;
  bump: ReleaseBump;
  reasons: string[];
}

export interface VersionInputs {
  /** The version of the last release tag, without its prefix. */
  released?: string | undefined;
  /** The version the manifests declare, for a first release. */
  declared?: string | undefined;
  /** A version the owner set. */
  override?: string | undefined;
  bump: BumpOutcome;
}

/**
 * Pure: the owner's version when given; else the last release's bumped; before any release, the
 * version the manifests declare, else 0.1.0. Undefined when the released version is not semver.
 */
export function plannedVersion({ released, declared, override, bump }: VersionInputs) {
  if (override) return { version: override, bump: bump.bump, reasons: ['set by the owner'] };
  if (released === undefined) return firstVersion(declared, bump);
  const version = nextVersion(released, bump.bump);
  return version && { version, ...bump };
}

function firstVersion(declared: string | undefined, bump: BumpOutcome): VersionPlan {
  const version = declared !== undefined && isVersion(declared) ? declared : '0.1.0';
  return { version, bump: bump.bump, reasons: ['first release'] };
}

function countReason(count: number, bump: ReleaseBump, what: string) {
  return count > 0 ? [{ bump, reason: `${count} ${what}` }] : [];
}

function higher(a: ReleaseBump, b: ReleaseBump): ReleaseBump {
  return order.indexOf(a) >= order.indexOf(b) ? a : b;
}
