import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtinPlugins } from '../packages/cli/src/runtime/builtins/index.ts';
import { toolPins } from './tool-pins.ts';

interface ImageTool {
  name: string;
  version: string;
  url: string | undefined;
  sha256: string | undefined;
}

const notInTable = ['tolva-metrics', 'golangci-lint'];
const imageTools = readFileSync(new URL('../deploy/container/tools.txt', import.meta.url), 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '' && !line.startsWith('#'))
  .map(imageTool);
const ciScript = readFileSync(new URL('ci-tools.sh', import.meta.url), 'utf8');
const ciChecksums = new Map(
  [...ciScript.matchAll(/ ([0-9a-f]{64}) \\\n\s+"\$gh_releases(\S+?)"/g)].map(([, sum, path]) => [
    `https://github.com${path}`,
    sum,
  ]),
);
const pins = toolPins(builtinPlugins());
const pinned = new Map(pins.map((tool) => [tool.name, tool.version]));
const binaries = imageTools.filter((tool) => tool.url !== undefined);

describe('the optional tools of the container image', () => {
  it('lists every tool a plugin pins but the engine and golangci-lint', () => {
    const listed = new Set(imageTools.map((tool) => tool.name));
    const missing = pins.map((tool) => tool.name).filter((name) => !listed.has(name));
    expect(missing.toSorted()).toEqual(notInTable.toSorted());
  });

  it.each(imageTools)('installs $name at the version its check pins', (tool) => {
    expect(tool.version).toBe(pinned.get(tool.name));
  });

  it.each(binaries)('downloads $name from a release of that version', (tool) => {
    expect(tool.url).toContain(`/v${tool.version}/`);
  });

  it.each(binaries.filter((tool) => ciChecksums.has(tool.url ?? '')))(
    'checks $name against the SHA-256 the CI tools script checks',
    (tool) => {
      expect(tool.sha256).toBe(ciChecksums.get(tool.url ?? ''));
    },
  );

  it('shares a release download with the CI tools script', () => {
    expect(binaries.filter((tool) => ciChecksums.has(tool.url ?? '')).length).toBeGreaterThan(0);
  });
});

function imageTool(line: string): ImageTool {
  const [name = '', version = '', , , url, sha256] = line.trim().split(/\s+/);
  return { name, version, url, sha256 };
}
