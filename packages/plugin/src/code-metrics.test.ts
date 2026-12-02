import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCodeMetrics, tolvaMetricsTool } from './code-metrics.ts';

const crate = new URL(`../../../${tolvaMetricsTool.builtFrom}/Cargo.toml`, import.meta.url);

describe('tolvaMetricsTool', () => {
  it('is pinned to the version of the crate it is built from', () => {
    const version = /^version = "([^"]+)"/m.exec(readFileSync(crate, 'utf8'))?.[1];
    expect(tolvaMetricsTool.version).toBe(version);
  });
});

describe('parseCodeMetrics', () => {
  it('reads the files of a schema 2 report', () => {
    const file = { path: 'a.py', language: 'python', lines: 3, code: 2, comment: 0, blank: 1 };
    const text = JSON.stringify({ schema: 2, files: [{ ...file, functions: [] }], totals: {} });
    expect(parseCodeMetrics(text)).toEqual([{ ...file, functions: [] }]);
  });

  it('rejects another schema', () => {
    expect(() => parseCodeMetrics('{"schema":1,"files":[]}')).toThrow(
      'tolva-metrics output schema 1 is not 2',
    );
  });
});
