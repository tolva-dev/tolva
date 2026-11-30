import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/core/testing';
import { safeKnipConfig, unsafeWorkspace } from './knip-config.ts';
import { knipPlugins } from './knip-plugins.ts';
import { knipSafeTool } from './knip.ts';

describe('safeKnipConfig', () => {
  it('turns off every knip plugin and any preprocessor', () => {
    const config = safeKnipConfig as Record<string, unknown>;
    expect(knipPlugins).toHaveLength(223);
    expect(knipPlugins.filter((name) => config[name] !== false)).toEqual([]);
    expect(config.preprocessor).toEqual([]);
  });

  it('gives every workspace the conventional entries', () => {
    const { workspaces } = safeKnipConfig;
    expect(Object.keys(workspaces)).toEqual(['.', '**']);
    expect(workspaces['**'].entry).toContain('**/*.config.{js,mjs,cjs,jsx,ts,tsx,mts,cts}');
  });

  it('is written outside the checkout and handed to knip', () => {
    expect(knipSafeTool.run.slice(-2)).toEqual(['--config', '{input}/knip.json']);
    expect(JSON.parse(knipSafeTool.files?.['knip.json'] ?? '')).toEqual(safeKnipConfig);
  });
});

describe('unsafeWorkspace', () => {
  it.each([
    [undefined, false],
    ['packages:\n  - packages/*\ncatalog:\n  zod: 4.0.0\n', false],
    ['packages: [a]\ninclude:\n  ./catalog.mjs: true\n', true],
    ['{ "include": [] }', true],
    ['"\\x69nclude": {}', true],
    ['packages: [a\n', true],
  ])('%j → %s', async (text, unsafe) => {
    const fs = memoryFs(text === undefined ? {} : { 'pnpm-workspace.yaml': text });
    expect((await unsafeWorkspace(fs)) !== undefined).toBe(unsafe);
  });
});
