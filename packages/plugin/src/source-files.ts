import type { Provider } from './contract.ts';
import type { Ecosystem } from './ecosystem.ts';

export interface SourceFile {
  path: string;
  lines: string[];
}

const generatedDirs = new Set(['dist', 'build', 'out', 'vendor', 'coverage', 'target', '.next']);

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

export function isTestFile(path: string): boolean {
  const name = path.split('/').at(-1) ?? '';
  const inTestDir = path
    .split('/')
    .some((part) => ['test', 'tests', 'spec', '__tests__'].includes(part));
  return (
    inTestDir || ['.test.', '.spec.', '_test.', '_spec.'].some((marker) => name.includes(marker))
  );
}

/** Build output, vendored code, bundles, and the files the ecosystems' tools generate. */
export function isGenerated(path: string, ecosystems: readonly Ecosystem[]): boolean {
  const parts = path.split('/');
  const name = parts.at(-1) ?? '';
  const suffixes = ecosystems.flatMap((ecosystem) => ecosystem.generatedSuffixes ?? []);
  return (
    parts.some((part) => generatedDirs.has(part)) ||
    suffixes.some((suffix) => name.endsWith(suffix)) ||
    name.includes('.min.')
  );
}
