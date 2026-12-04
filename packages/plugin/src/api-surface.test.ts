import { describe, expect, it } from 'vitest';
import { apiSurfaceAt, apiSurfaceTool, parseApiSurface } from './api-surface.ts';
import { toolsOf } from './testing/tools.ts';

const signature = { name: 'f', kind: 'function', line: 1, exported: true, params: [] };
const report = (paths: string[], unmeasured?: string[]) =>
  JSON.stringify({
    schema: 1,
    files: paths.map((path) => ({ path, language: 'typescript', signatures: [signature] })),
    ...(unmeasured && { unmeasured }),
  });

describe('apiSurfaceTool', () => {
  it('runs the engine’s api subcommand over the checkout', () => {
    expect(apiSurfaceTool.run).toEqual(['api', '--root', '{root}']);
  });
});

describe('parseApiSurface', () => {
  it('reads the files of a schema 1 report', () => {
    expect(parseApiSurface(report(['a.ts']))).toEqual({
      files: [{ path: 'a.ts', language: 'typescript', signatures: [signature] }],
      unmeasured: [],
    });
  });

  it('reads the files the engine could not measure', () => {
    expect(parseApiSurface(report([], ['b.ts'])).unmeasured).toEqual(['b.ts']);
  });

  it('rejects another schema', () => {
    expect(() => parseApiSurface('{"schema":2,"files":[]}')).toThrow(
      'tolva-metrics api schema 2 is not 1',
    );
  });
});

describe('apiSurfaceAt', () => {
  it('leaves out test files, measured or not', async () => {
    const text = report(['src/a.ts', 'src/a.test.ts'], ['src/b.ts', 'src/b.test.ts']);
    const surface = await apiSurfaceAt(toolsOf({ 'tolva-metrics api': text }));
    expect(surface.files.map((file) => file.path)).toEqual(['src/a.ts']);
    expect(surface.unmeasured).toEqual(['src/b.ts']);
  });
});
