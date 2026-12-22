/** The release dates a registry lists for one package. */
export interface PackageReleases {
  /** The latest stable version the registry names; none when it names none. */
  latest?: string;
  /** Release times by version, as ISO 8601 strings. */
  dates: Record<string, string>;
}

/** A registry's release history of packages, for the lockfiles of some package managers. */
export interface ReleaseHistorySource {
  /** Names the cache entries of this registry, as `npm`. */
  registry: string;
  /** The package manager facts whose lockfiles hold its packages. */
  packageManagers: string[];
  /** The https URL of one package's document. */
  url(name: string): string;
  headers?: Record<string, string>;
  /** The releases in that document; throws on a document of another shape. */
  read(body: unknown): PackageReleases;
  /**
   * The command that installs one version of a command-line package for the user, replacing the
   * one installed: what `operate:daemon --self-update` runs when tolva came from this registry.
   */
  install?(name: string, version: string): string[];
}

/**
 * Looks up a package's releases, from a cache or the registry; undefined when neither has them
 * (offline, or the registry failed). A package the registry does not know has no dates.
 */
export type PackageReleaseLookup = (
  source: ReleaseHistorySource,
  name: string,
) => Promise<PackageReleases | undefined>;

const yearMs = 365.25 * 24 * 60 * 60_000;

/**
 * Years from the release of `version` to the release of the latest version (libyear), never below
 * 0; undefined when either release has no date.
 */
export function libyearOf(releases: PackageReleases, version: string): number | undefined {
  const locked = Date.parse(releases.dates[version] ?? '');
  const latest = Date.parse(releases.dates[releases.latest ?? ''] ?? '');
  return Number.isNaN(locked) || Number.isNaN(latest)
    ? undefined
    : Math.max(0, (latest - locked) / yearMs);
}
