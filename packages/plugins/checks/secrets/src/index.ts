import {
  outputOf,
  signalOf,
  type Ecosystem,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';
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
      (path) => !binary.test(path) && !lockfile(path) && !isGenerated(path),
    );
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.flatMap((path, index) => hitsIn(path, texts[index]));
  },
};

export const committedSecret: Rule = {
  id: 'secrets/committed',
  summary: 'Credentials committed to the repository, by well-known token formats',
  aspect: 'security',
  severity: 'high',
  uses: [committedSecrets.id],
  detect: (input) =>
    outputOf(input, committedSecrets).map((hit) =>
      signalOf(committedSecret, 'secrets', {
        target: { kind: 'file', id: hit.path },
        location: { path: hit.path, startLine: hit.line },
        message: `Possible ${hit.kind} (${hit.preview}); rotate it, then remove it from the repository`,
        value: { kind: hit.kind },
        key: [hit.path, hit.kind, hit.preview],
        fixable: 'none',
      }),
    ),
};

export const secrets: Module = {
  id: 'secrets',
  summary: 'Committed credentials: cloud, forge, chat, payment, and AI API keys, and private keys',
  appliesTo: () => true,
  providers: [committedSecrets],
  rules: [committedSecret],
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

export const plugin: Plugin = { name: '@tolva/plugin-checks-secrets', modules: [secrets] };

export default plugin;
