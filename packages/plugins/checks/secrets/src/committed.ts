import type { Ecosystem, Provider } from '@tolva/plugin';
import { isGenerated } from '@tolva/plugin';
import { isPlaceholder, secretPatterns } from './patterns.ts';

export interface SecretHit {
  path: string;
  line: number;
  kind: string;
  preview: string;
}

const binary =
  /\.(?:png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|jar|woff2?|ttf|otf|mp[34]|wasm|so|dylib|exe)$/i;
const maxBytes = 1_000_000;

export const committedSecrets: Provider<SecretHit[]> = {
  id: 'committed-secrets',
  async run({ fs, ecosystems }) {
    const found = await Promise.all(
      ['**/*', '**/.*', '.*/**/*'].map((pattern) => fs.glob(pattern)),
    );
    const lockfile = lockfileOf(ecosystems);
    const paths = [...new Set(found.flat())].filter(
      (path) => !binary.test(path) && !lockfile(path) && !isGenerated(path, ecosystems),
    );
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.flatMap((path, index) => hitsIn(path, texts[index]));
  },
};

/** Whether a path is a lockfile the ecosystems name, in any directory. */
function lockfileOf(ecosystems: readonly Ecosystem[]): (path: string) => boolean {
  const names = new Set(
    ecosystems.flatMap((ecosystem) => ecosystem.lockfiles ?? []).map((spec) => spec.path),
  );
  return (path) => names.has(path.split('/').at(-1) ?? path);
}

function hitsIn(path: string, text: string | undefined): SecretHit[] {
  if (text === undefined || text.length > maxBytes || text.includes('\u0000')) return [];
  return text.split('\n').flatMap((line, index) =>
    secretPatterns.flatMap(({ kind, pattern }) => {
      const match = pattern.exec(line)?.[0];
      return match && !isPlaceholder(match)
        ? [{ path, line: index + 1, kind, preview: `${match.slice(0, 8)}…` }]
        : [];
    }),
  );
}
