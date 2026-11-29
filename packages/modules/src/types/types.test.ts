import { describe, expect, it } from 'vitest';
import { signalsOf } from '../check.fixtures.ts';
import { types } from './index.ts';

const ts = { languages: ['typescript'] };

describe('types module', () => {
  it('counts type escapes per file outside tests and generated code', async () => {
    const files = {
      'tsconfig.json': '{ "compilerOptions": { "strict": true } }',
      'src/a.ts': 'const a: any = 1;\n// @ts-ignore\nb();\nconst c = d as any;\n',
      'src/b.py': 'x = f()  # type: ignore\n',
      'src/c.ts':
        'const ok: number = 1;\nconst s = ": any";\ntype AnyReport = A;\nconst r: AnyReport = x;\nconst company = 1;\n/** The hold rule: any other action. */\n// note: any value\nconst y = 1; // ok: any\n',
      'src/a.test.ts': 'const t: any = 1;\n',
      'dist/a.ts': 'const g: any = 1;\n',
      'src/types.d.ts': 'declare const h: any;\n',
    };
    const signals = await signalsOf(types, files, ts);
    expect(signals.map((s) => [s.location?.path, s.value.count, s.location?.startLine])).toEqual([
      ['src/a.ts', 3, 1],
      ['src/b.py', 1, 1],
    ]);
    expect(signals[0]?.fixable).toBe('agent');
  });

  it('reports strict mode off unless a base config may enable it', async () => {
    const strict = async (text: string) =>
      (await signalsOf(types, { 'tsconfig.json': text }, ts)).map((s) => s.rule);
    expect(await strict('{\n  // no strict\n  "compilerOptions": {}\n}')).toEqual([
      'types/strict-off',
    ]);
    expect(await strict('{ "compilerOptions": { "strict" : false } }')).toEqual([
      'types/strict-off',
    ]);
    expect(await strict('{ "compilerOptions": { "strict": true, } }')).toEqual([]);
    expect(await strict('{ "extends": "@tsconfig/strictest" }')).toEqual([]);
    const base = await signalsOf(types, { 'tsconfig.base.json': '{}' }, ts);
    expect(base.map((s) => s.location?.path)).toEqual(['tsconfig.base.json']);
  });

  it('applies to TypeScript and Python only', async () => {
    expect(await signalsOf(types, { 'a.ts': 'let a: any;' }, { languages: ['ruby'] })).toEqual([]);
  });
});
