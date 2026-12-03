import type { Ecosystem, Provider, UnusedItem } from '@tolva/plugin';

export const sync = { command: 'toy', args: ['lock'] };

/** Items one toy tool finds unused, as the ecosystems' providers return them. */
export const toyItems: UnusedItem[] = [
  { kind: 'file', path: 'src/orphan.toy', name: 'src/orphan.toy' },
  { kind: 'file', path: 'dist/bundle.toy', name: 'dist/bundle.toy' },
  { kind: 'export', path: 'src/lib.toy', name: 'helper', line: 2 },
  { kind: 'type', path: 'src/lib.toy', name: 'Shape', line: 3 },
  { kind: 'dependency', path: 'toy.json', name: 'left-pad', line: 4 },
  { kind: 'devDependency', path: 'pkg/toy.json', name: 'chalk', line: 5 },
];

export const toyFinder: Provider<UnusedItem[]> = { id: 'toy-finder', run: async () => toyItems };

/** A language whose manifest is `toy.json` (one name per line) and whose tool feeds `unused`. */
export function toyLanguage(finder: Provider<UnusedItem[]> = toyFinder): Ecosystem {
  return {
    id: 'toy',
    lockfiles: [
      { path: 'toy.lock', packageManager: 'toy' },
      { path: 'other.lock', packageManager: 'other' },
    ],
    commands: [{ packageManager: 'toy', tool: 'toy', syncLockfile: () => [sync] }],
    manifestEdits: [{ file: 'toy.json', without: (text, _, name) => withoutLine(text, name) }],
    moduleRules: [
      {
        module: 'unused',
        providers: [finder],
        rules: [],
        feeds: ['unused/file', 'unused/export', 'unused/dependency', 'unused/dev-dependency'],
      },
    ],
  };
}

function withoutLine(text: string, name: string): string | undefined {
  const lines = text.split('\n');
  return lines.includes(name) ? lines.filter((line) => line !== name).join('\n') : undefined;
}
