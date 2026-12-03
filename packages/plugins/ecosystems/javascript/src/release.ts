import type { FileSystem, PackSmoke, PackStep, ReleaseSupport, RepoFacts } from '@tolva/plugin';

/** The version in package.json, and the npm pack → install → import smoke of the package. */
export const javascriptRelease: ReleaseSupport = {
  bump: [{ file: 'package.json', version: packageVersion, bump: withPackageVersion }],
  pack: [
    {
      id: 'npm-pack',
      applies: async (_, fs) => loadable(manifestOf(await fs.read('package.json'))),
      steps: packSteps,
    } satisfies PackSmoke,
  ],
};

/** The top-level `version` of a package.json text; undefined when it has none or does not parse. */
export function packageVersion(text: string): string | undefined {
  const version = manifestOf(text)?.version;
  return typeof version === 'string' ? version : undefined;
}

/** The text with only the top-level version replaced, so the rest stays byte for byte. */
export function withPackageVersion(text: string, version: string): string | undefined {
  const current = packageVersion(text);
  if (current === undefined) return undefined;
  const declared = new RegExp(`("version"\\s*:\\s*)${escapeRegExp(JSON.stringify(current))}`);
  const edited = text.replace(declared, (_, key: string) => `${key}${JSON.stringify(version)}`);
  return packageVersion(edited) === version ? edited : undefined;
}

async function packSteps(directory: string, fs: FileSystem, facts: RepoFacts): Promise<PackStep[]> {
  const manifest = manifestOf(await fs.read('package.json'));
  const { name, version } = { name: String(manifest?.name), version: String(manifest?.version) };
  const tool = facts.packageManagers.includes('pnpm') ? 'pnpm' : 'npm';
  const install = ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-package-lock'];
  return [
    { cwd: 'root', command: tool, args: ['pack', '--pack-destination', directory] },
    { cwd: 'scratch', command: 'npm', args: [...install, `./${tarballOf(name, version)}`] },
    { cwd: 'scratch', command: 'node', args: ['--input-type=module', '-e', importCode(name)] },
  ];
}

/** The archive `npm pack` and `pnpm pack` name a package's tarball. */
export function tarballOf(name: string, version: string): string {
  return `${name.replace(/^@/, '').replace('/', '-')}-${version}.tgz`;
}

function importCode(name: string): string {
  return `await import(${JSON.stringify(name)});`;
}

/** A public package with a valid name and version and an entry point to import. */
function loadable(manifest: Record<string, unknown> | undefined): boolean {
  if (!manifest || manifest.private === true) return false;
  const named = typeof manifest.name === 'string' && packageName.test(manifest.name);
  const entry = ['exports', 'main', 'module'].some((key) => manifest[key] !== undefined);
  return named && typeof manifest.version === 'string' && entry;
}

function manifestOf(text: string | undefined): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(text ?? '');
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

const packageName = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
}
