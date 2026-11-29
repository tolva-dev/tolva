import { join } from 'node:path';
import { runCheck } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs } from './cli/io.fixtures.ts';
import { loadPlugin } from './plugins.ts';

const repository = join(import.meta.dirname, '..', '..', '..', '..');
const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

describe('example plugins', () => {
  it('loads the license header example and runs its rule with module config', async () => {
    const plugin = await loadPlugin('./examples/tolva-plugin-license-header/index.ts', repository);
    expect(plugin.name).toBe('tolva-plugin-license-header');
    const fs = memoryFs({
      'src/a.ts': '// SPDX-License-Identifier: ISC\nexport const a = 1;\n',
      'src/b.ts': 'export const b = 2;\n',
      'scripts/c.ts': 'run();\n',
    });
    const config = { 'license-header': { files: 'src/' } };
    const report = await runCheck({ modules: plugin.modules ?? [], fs, facts, config });
    const signals = report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
    expect(signals.map((s) => s.location?.path)).toEqual(['src/b.ts']);
  });
});
