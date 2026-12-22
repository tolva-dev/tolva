import { describe, expect, it } from 'vitest';
import {
  behaviorSurfaceAt,
  behaviorSurfaceTool,
  parseBehaviorSurface,
} from './behavior-surface.ts';
import { toolsOf } from './testing/tools.ts';

const entry = { kind: 'route', name: 'GET /users', framework: 'express', line: 3 };
const test = { name: 'lists users', line: 5 };
const report = (unmeasured?: string[]) =>
  JSON.stringify({
    schema: 1,
    files: [
      { path: 'src/app.ts', language: 'typescript', entries: [entry] },
      { path: 'src/app.test.ts', language: 'typescript', entries: [entry], tests: [test] },
    ],
    ...(unmeasured && { unmeasured }),
  });

describe('behaviorSurfaceTool', () => {
  it('runs the engine’s behavior subcommand over the checkout', () => {
    expect(behaviorSurfaceTool.run).toEqual(['behavior', '--root', '{root}']);
  });
});

describe('parseBehaviorSurface', () => {
  it('reads the files and those the engine could not measure', () => {
    const surface = parseBehaviorSurface(report(['b.ts']));
    expect(surface.files).toHaveLength(2);
    expect(surface.unmeasured).toEqual(['b.ts']);
  });

  it('rejects another schema', () => {
    expect(() => parseBehaviorSurface('{"schema":2,"files":[]}')).toThrow(
      'tolva-metrics behavior schema 2 is not 1',
    );
  });
});

describe('behaviorSurfaceAt', () => {
  it('keeps the tests of test files but not their entry points', async () => {
    const surface = await behaviorSurfaceAt(toolsOf({ 'tolva-metrics behavior': report() }));
    expect(surface.files).toEqual([
      { path: 'src/app.ts', language: 'typescript', entries: [entry] },
      { path: 'src/app.test.ts', language: 'typescript', entries: [], tests: [test] },
    ]);
  });
});
