import type { Provider } from './contract.ts';
import type { Ecosystem } from './ecosystem.ts';

export interface SourceFile {
  path: string;
  lines: string[];
}

/**
 * Source files written by people, by the extensions the ecosystems declare: no declaration files,
 * bundles, or build output.
 */
export const sourceFiles: Provider<SourceFile[]> = {
  id: 'source-files',
  async run({ fs, ecosystems }) {
    const pattern = sourcePattern(ecosystems);
    if (!pattern) return [];
    const paths = (await fs.glob(pattern)).filter((path) => !isGenerated(path, ecosystems));
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({ path, lines: (texts[index] ?? '').split('\n') }));
  },
};

/** A glob of every declared source extension, or undefined when no ecosystem declares one. */
export function sourcePattern(ecosystems: readonly Ecosystem[]): string | undefined {
  const extensions = [...new Set(ecosystems.flatMap((each) => each.sourceExtensions ?? []))];
  if (extensions.length === 0) return undefined;
  return extensions.length === 1 ? `**/*.${extensions[0]}` : `**/*.{${extensions.join(',')}}`;
}

/** In a `test`, `tests`, `spec`, or `__tests__` directory, or named `*.test.*`, `*_spec.*`, and so on. */
export function isTestFile(path: string): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return testDir.test(path) || testMarkers.some((marker) => name.includes(marker));
}

/** Build output, vendored code, bundles, and the files the ecosystems' tools generate. */
export function isGenerated(path: string, ecosystems: readonly Ecosystem[]): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return (
    generatedDir.test(path) ||
    minified.test(name) ||
    generatedSuffixes(ecosystems).some((suffix) => name.endsWith(suffix))
  );
}

// Called for every file by many rules, so each check is one precompiled pattern.
const testDir = /(^|\/)(test|tests|spec|__tests__)(\/|$)/;
const testMarkers = ['.test.', '.spec.', '_test.', '_spec.'];
const generatedDir = /(^|\/)(dist|build|out|vendor|coverage|target|\.next)(\/|$)/;
const minified = /\.min\./;
const suffixesOf = new WeakMap<readonly Ecosystem[], string[]>();

function generatedSuffixes(ecosystems: readonly Ecosystem[]): string[] {
  const known = suffixesOf.get(ecosystems);
  if (known) return known;
  const suffixes = ecosystems.flatMap((ecosystem) => ecosystem.generatedSuffixes ?? []);
  suffixesOf.set(ecosystems, suffixes);
  return suffixes;
}
