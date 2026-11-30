import type { PackageManagerCommands } from '@tolva/plugin';

const numeric = new Intl.Collator('en', { numeric: true });

/** Moves every older locked version of a crate to the newest compatible one. */
export const cargoCommands: PackageManagerCommands = {
  packageManager: 'cargo',
  tool: 'cargo',
  dedupe: ({ name, versions }) => {
    const [newest = '', ...older] = versions.toSorted((a, b) => numeric.compare(b, a));
    return older.map((version) => ({
      command: 'cargo',
      args: ['update', '--package', `${name}@${version}`, '--precise', newest],
    }));
  },
};
