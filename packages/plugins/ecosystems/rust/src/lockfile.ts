import type { Locked } from '@tolva/plugin';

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
