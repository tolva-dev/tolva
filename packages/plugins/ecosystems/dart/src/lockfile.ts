import type { Locked, LockfileSpec } from '@tolva/plugin';
import { sectionEntries } from './yaml-keys.ts';

const declaredSections = ['dependencies', 'dev_dependencies'];

/**
 * pubspec.lock, expected beside an application's pubspec.yaml (`publish_to: none`) that depends on
 * packages: a published package leaves the versions to the applications that use it.
 */
export const pubspecLock: LockfileSpec = {
  path: 'pubspec.lock',
  packageManager: 'pub',
  parse: pubPackages,
  expected: async (fs) => {
    const text = (await fs.read('pubspec.yaml')) ?? '';
    const application = /^publish_to:\s*["']?none["']?\s*(#.*)?$/m.test(text);
    return application && declared(text).length > 0 ? ['pubspec.lock'] : [];
  },
  unlocked: async (text, fs) => {
    const locked = new Set(pubPackages(text).map(({ name }) => name));
    const manifest = (await fs.read('pubspec.yaml')) ?? '';
    return [...new Set(declared(manifest))].filter((name) => !locked.has(name)).toSorted();
  },
};

/** The `packages` of a pubspec.lock with their `version`. */
function pubPackages(text: string): Locked[] {
  return sectionEntries(text, 'packages').flatMap(({ key, lines }) => {
    const version = lines
      .map((line) => /^\s+version:\s*"?([^"\s]+)"?/.exec(line)?.[1])
      .find(Boolean);
    return version ? [{ name: key, version }] : [];
  });
}

function declared(pubspec: string): string[] {
  return declaredSections.flatMap((section) =>
    sectionEntries(pubspec, section).map(({ key }) => key),
  );
}
