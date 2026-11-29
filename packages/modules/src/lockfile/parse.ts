export interface Locked {
  name: string;
  version: string;
}

/** Packages of a pnpm-lock.yaml (v6 to v9): the two-space keys under each top-level packages map. */
export function pnpmPackages(text: string): Locked[] {
  let inPackages = false;
  return text.split('\n').flatMap((line) => {
    if (/^\S/.test(line)) inPackages = line.startsWith('packages:');
    if (!inPackages || !/^ {2}\S/.test(line) || !line.trimEnd().endsWith(':')) return [];
    const key = line.trim().slice(0, -1).replaceAll("'", '').replace(/^\//, '').split('(')[0] ?? '';
    return splitAt(key);
  });
}

/** Packages of a package-lock.json v2 or v3. */
export function npmPackages(text: string): Locked[] {
  const packages =
    (JSON.parse(text) as { packages?: Record<string, { version?: string }> }).packages ?? {};
  return Object.entries(packages).flatMap(([path, entry]) => {
    const index = path.lastIndexOf('node_modules/');
    return index === -1 || !entry.version
      ? []
      : [{ name: path.slice(index + 'node_modules/'.length), version: entry.version }];
  });
}

/** Packages of a yarn.lock, v1 or berry: an entry header with its specifiers, then its version line. */
export function yarnPackages(text: string): Locked[] {
  let name: string | undefined;
  return text.split('\n').flatMap((line) => {
    if (/^\S/.test(line) && line.endsWith(':') && !line.startsWith('#')) {
      name = splitAt(line.slice(0, -1).split(',')[0]?.trim().replaceAll('"', '') ?? '')[0]?.name;
      return [];
    }
    const trimmed = line.trim();
    const prefix = ['version ', 'version: '].find((each) => trimmed.startsWith(each));
    const version = prefix ? trimmed.slice(prefix.length).replaceAll('"', '') : undefined;
    return name && version ? [{ name, version }] : [];
  });
}

/** Packages of a Cargo.lock: each [[package]] table's name and version. */
export function cargoPackages(text: string): Locked[] {
  return text
    .split('[[package]]')
    .slice(1)
    .flatMap((table) => {
      const field = (key: string) =>
        table
          .split('\n')
          .map((line) => line.trim())
          .find((line) => line.startsWith(`${key} = `))
          ?.slice(key.length + 3)
          .replaceAll('"', '');
      const name = field('name');
      const version = field('version');
      return name && version ? [{ name, version }] : [];
    });
}

function splitAt(key: string): Locked[] {
  const at = key.lastIndexOf('@');
  return at > 0 ? [{ name: key.slice(0, at), version: key.slice(at + 1) }] : [];
}
