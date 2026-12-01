import type { Ecosystem, FileSystem, Provider, RuntimeSpec } from '@tolva/core';

export interface RuntimeVersion {
  runtime: string;
  version: string;
  path: string;
  line: number;
}

/** Runtime versions a repository pins: version files, setup actions, and container images. */
export const runtimeVersions: Provider<RuntimeVersion[]> = {
  id: 'runtime-versions',
  async run({ fs, ecosystems }) {
    const specs = runtimeSpecsOf(ecosystems);
    const versionFiles = specs.flatMap((spec) =>
      spec.files.map((file) => ({ ...file, runtime: spec.id })),
    );
    const scanned = [...(await configPaths(fs, ecosystems)), '.tool-versions'];
    const [texts, fileTexts] = await Promise.all([
      Promise.all(scanned.map((path) => fs.read(path))),
      Promise.all(versionFiles.map((file) => fs.read(file.path))),
    ]);
    const pinned = versionFiles.flatMap((file, index) => {
      const text = fileTexts[index];
      const version =
        text === undefined
          ? undefined
          : (file.read?.(text) ?? (file.read ? undefined : text.trim()));
      return version ? [{ runtime: file.runtime, version, path: file.path, line: 1 }] : [];
    });
    return [...pinned, ...scanned.flatMap((path, index) => linesOf(specs, path, texts[index]))];
  },
};

/** Every runtime the ecosystems declare, in load order. */
export function runtimeSpecsOf(ecosystems: readonly Ecosystem[]): RuntimeSpec[] {
  return ecosystems.flatMap((ecosystem) => ecosystem.runtimes ?? []);
}

/** The configuration files the ecosystems name as pinning runtimes, each once. */
async function configPaths(fs: FileSystem, ecosystems: readonly Ecosystem[]): Promise<string[]> {
  const globs = ecosystems.flatMap((ecosystem) => ecosystem.runtimeConfigs ?? []);
  const found = await Promise.all(globs.map((glob) => fs.glob(glob)));
  return [...new Set(found.flat())];
}

function linesOf(specs: RuntimeSpec[], path: string, text: string | undefined): RuntimeVersion[] {
  if (text === undefined) return [];
  return text
    .split('\n')
    .flatMap((line, index) =>
      lineVersions(specs, path, line.trim()).map((v) => ({ ...v, path, line: index + 1 })),
    );
}

function lineVersions(
  specs: RuntimeSpec[],
  path: string,
  line: string,
): { runtime: string; version: string }[] {
  if (path === '.tool-versions') {
    const [tool = '', version = ''] = line.split(/\s+/);
    const spec = specs.find((each) => each.tools.includes(tool));
    return spec ? [{ runtime: spec.id, version }] : [];
  }
  const setup = specs.find(
    (spec) => line.startsWith(spec.setupKey) || line.startsWith(`- ${spec.setupKey}`),
  );
  if (setup)
    return valuesAfter(line, setup.setupKey).map((version) => ({ runtime: setup.id, version }));
  const found = specs.flatMap((spec) =>
    spec.images.flatMap((image) =>
      tagsOf(line, image).map((version) => ({ runtime: spec.id, version })),
    ),
  );
  return found.filter(
    (each, index) =>
      found.findIndex(
        (other) => other.runtime === each.runtime && other.version === each.version,
      ) === index,
  );
}

/** Tags after `image:` where the image name starts a token, so `node:` does not match `mynode:`. */
function tagsOf(line: string, image: string): string[] {
  return line
    .split(`${image}:`)
    .slice(1)
    .flatMap((rest, index, all) => {
      const before =
        index === 0 ? line.slice(0, line.indexOf(`${image}:`)) : (all[index - 1] ?? '');
      const boundary = before === '' || /[\s/"'=]$/.test(before);
      const tag = /^v?\d+(?:\.\d+)*/.exec(rest)?.[0];
      return boundary && tag ? [tag] : [];
    });
}

function valuesAfter(line: string, key: string): string[] {
  const [value = ''] = line.slice(line.indexOf(key) + key.length).split('#');
  return value
    .replaceAll(/[[\]'"]/g, '')
    .split(',')
    .map((each) => each.trim().replace(/\.x$/, ''))
    .filter(Boolean);
}
