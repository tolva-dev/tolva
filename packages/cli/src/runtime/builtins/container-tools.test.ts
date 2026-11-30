import { readFileSync } from 'node:fs';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { builtinModules } from './index.ts';

interface ImageTool {
  name: string;
  version: string;
  url: string | undefined;
}

const table = new URL('../../../../../deploy/container/tools.txt', import.meta.url);
const imageTools = readFileSync(table, 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '' && !line.startsWith('#'))
  .map(imageTool);
const pinned = new Map(builtinTools().map((tool) => [tool.name, tool.version]));

describe('the optional tools of the container image', () => {
  it.each(imageTools)('installs $name at the version its check pins', (tool) => {
    expect(tool.version).toBe(pinned.get(tool.name));
  });

  it.each(imageTools.filter((tool) => tool.url !== undefined))(
    'downloads $name from a release of that version',
    (tool) => {
      expect(tool.url).toContain(`/v${tool.version}/`);
    },
  );
});

function imageTool(line: string): ImageTool {
  const [name = '', version = '', , , url] = line.trim().split(/\s+/);
  return { name, version, url };
}

function builtinTools(): ToolRequirement[] {
  return builtinModules.flatMap((module) => [
    ...(module.requires?.tools ?? []),
    ...(module.providers ?? []).flatMap((provider) => provider.requires?.tools ?? []),
  ]);
}
