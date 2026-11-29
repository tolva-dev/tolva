import type { Provider } from './contract.ts';

export interface SourceFile {
  path: string;
  lines: string[];
}

const pattern = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,py,rb,rs,go,kt,java}';
const generatedDirs = new Set(['dist', 'build', 'out', 'vendor', 'coverage', 'target', '.next']);

/** Source files written by people: no declaration files, bundles, or build output. */
export const sourceFiles: Provider<SourceFile[]> = {
  id: 'source-files',
  async run({ fs }) {
    const paths = (await fs.glob(pattern)).filter((path) => !isGenerated(path));
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({ path, lines: (texts[index] ?? '').split('\n') }));
  },
};

export function isTestFile(path: string): boolean {
  const name = path.split('/').at(-1) ?? '';
  const inTestDir = path
    .split('/')
    .some((part) => ['test', 'tests', 'spec', '__tests__'].includes(part));
  return (
    inTestDir || ['.test.', '.spec.', '_test.', '_spec.'].some((marker) => name.includes(marker))
  );
}

/** Build output, vendored code, declaration files, and bundles. */
export function isGenerated(path: string): boolean {
  const parts = path.split('/');
  const name = parts.at(-1) ?? '';
  return (
    parts.some((part) => generatedDirs.has(part)) ||
    name.endsWith('.d.ts') ||
    name.includes('.min.')
  );
}
