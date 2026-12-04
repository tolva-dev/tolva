import { lineEntries, type FileSystem, type Locked, type LockfileSpec } from '@tolva/plugin';
import { lockedSpec } from './updates.ts';

/**
 * Gemfile.lock, expected beside a Gemfile that names gems unless a gemspec at the root makes the
 * repository a gem, which leaves the versions to the applications that install it. Its
 * `DEPENDENCIES` section lists every gem the Gemfile names.
 */
export const gemfileLock: LockfileSpec = {
  path: 'Gemfile.lock',
  packageManager: 'bundler',
  parse: gemSpecs,
  expected: async (fs) => {
    const gem = (await fs.glob('*.gemspec')).length > 0;
    return !gem && (await gemfileGems(fs)).length > 0 ? ['Gemfile.lock'] : [];
  },
  unlocked: async (text, fs) => {
    const locked = new Set(dependencies(text));
    return [...new Set(await gemfileGems(fs))].filter((name) => !locked.has(name)).toSorted();
  },
};

/** The specs of a Gemfile.lock, a gem built for several platforms once per version. */
function gemSpecs(text: string): Locked[] {
  const unique = new Set(
    lineEntries(text, lockedSpec).map(([name, version]) => `${name} ${version}`),
  );
  return [...unique].map((entry) => {
    const [name = '', version = ''] = entry.split(' ');
    return { name, version };
  });
}

/** The gem names of the `DEPENDENCIES` section, as `rails` of `  rails (~> 7.1)!`. */
function dependencies(text: string): string[] {
  const section = text.split(/^DEPENDENCIES$/m)[1]?.split(/^\S/m)[0] ?? '';
  return section.split('\n').flatMap((line) => /^ {2}([^\s!(]+)/.exec(line)?.[1] ?? []);
}

async function gemfileGems(fs: FileSystem): Promise<string[]> {
  const text = (await fs.read('Gemfile')) ?? '';
  return [...text.matchAll(/^\s*gem\s*\(?\s*["']([^"']+)["']/gm)].map((match) => match[1] ?? '');
}
