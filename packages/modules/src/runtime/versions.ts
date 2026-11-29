import type { Provider } from '@tolva/core';
import type { Runtime } from './eol.ts';

export interface RuntimeVersion {
  runtime: Runtime;
  version: string;
  path: string;
  line: number;
}

const versionFiles: [string, Runtime][] = [
  ['.nvmrc', 'node'],
  ['.node-version', 'node'],
  ['.ruby-version', 'ruby'],
  ['.python-version', 'python'],
];
const toolNames: Record<string, Runtime> = {
  nodejs: 'node',
  node: 'node',
  ruby: 'ruby',
  python: 'python',
};
const setupKeys: [string, Runtime][] = [
  ['node-version:', 'node'],
  ['ruby-version:', 'ruby'],
  ['python-version:', 'python'],
];
const image = /\b(?:cimg\/)?(node|ruby|python):v?(\d+(?:\.\d+)?)/g;

/** Runtime versions a repository pins: version files, setup actions, and container images. */
export const runtimeVersions: Provider<RuntimeVersion[]> = {
  id: 'runtime-versions',
  async run({ fs }) {
    const scanned = [
      ...(await fs.glob('.github/workflows/*.{yml,yaml}')),
      ...(await fs.glob('**/{Dockerfile,*.Dockerfile,Dockerfile.*}')),
      '.circleci/config.yml',
      '.tool-versions',
      ...versionFiles.map(([path]) => path),
    ];
    const texts = await Promise.all(scanned.map((path) => fs.read(path)));
    return scanned.flatMap((path, index) => versionsIn(path, texts[index]));
  },
};

function versionsIn(path: string, text: string | undefined): RuntimeVersion[] {
  if (text === undefined) return [];
  const file = versionFiles.find(([name]) => name === path);
  if (file) return [{ runtime: file[1], version: text.trim(), path, line: 1 }];
  return text
    .split('\n')
    .flatMap((line, index) =>
      lineVersions(path, line).map((v) => ({ ...v, path, line: index + 1 })),
    );
}

function lineVersions(path: string, line: string): Omit<RuntimeVersion, 'path' | 'line'>[] {
  const trimmed = line.trim();
  if (path === '.tool-versions') {
    const [tool = '', version = ''] = trimmed.split(/\s+/);
    const runtime = toolNames[tool];
    return runtime ? [{ runtime, version }] : [];
  }
  const setup = setupKeys.find(
    ([key]) => trimmed.startsWith(key) || trimmed.startsWith(`- ${key}`),
  );
  if (setup)
    return valuesAfter(trimmed, setup[0]).map((version) => ({ runtime: setup[1], version }));
  return [...trimmed.matchAll(image)].map((match) => ({
    runtime: match[1] as Runtime,
    version: match[2] ?? '',
  }));
}

function valuesAfter(line: string, key: string): string[] {
  const [value = ''] = line.slice(line.indexOf(key) + key.length).split('#');
  return value
    .replaceAll(/[[\]'"]/g, '')
    .split(',')
    .map((each) => each.trim().replace(/\.x$/, ''))
    .filter(Boolean);
}
