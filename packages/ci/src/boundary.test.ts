import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

/**
 * What `tolva-ci` never bundles: the CLI's own commands, the daemon, the notify step, agent edits.
 * The built-in plugin list still brings every plugin, agent runners and notifiers included.
 */
const outside = [
  /^\.\.\/cli\//,
  /^\.\.\/runtime\/src\/daemon\/(?!process\.ts$)/,
  /^\.\.\/runtime\/src\/(notify|edits|rank)\//,
];

async function bundledSources(): Promise<string[]> {
  const { metafile } = await build({
    absWorkingDir: fileURLToPath(new URL('..', import.meta.url)),
    entryPoints: ['src/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  return Object.keys(metafile.inputs);
}

describe('tolva-ci', () => {
  it('bundles none of the CLI, the daemon, the notify step, or agent edits', async () => {
    const sources = await bundledSources();
    expect(sources.filter((source) => outside.some((pattern) => pattern.test(source)))).toEqual([]);
    expect(sources).toContain('src/commands/stage/verify/index.ts');
  }, 60_000);
});
