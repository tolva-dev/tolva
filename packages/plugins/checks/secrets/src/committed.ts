import type { Provider } from '@tolva/plugin';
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
const lockfiles =
  /(?:^|\/)(?:pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Cargo\.lock|Gemfile\.lock|poetry\.lock|go\.sum)$/;
const maxBytes = 1_000_000;

export const committedSecrets: Provider<SecretHit[]> = {
  id: 'committed-secrets',
  async run({ fs }) {
    const found = await Promise.all(
      ['**/*', '**/.*', '.*/**/*'].map((pattern) => fs.glob(pattern)),
    );
    const paths = [...new Set(found.flat())].filter(
      (path) => !binary.test(path) && !lockfiles.test(path) && !isGenerated(path),
    );
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.flatMap((path, index) => hitsIn(path, texts[index]));
  },
};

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
