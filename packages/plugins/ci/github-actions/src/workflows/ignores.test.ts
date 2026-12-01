import { describe, expect, it } from 'vitest';
import { actionlintIgnores, zizmorIgnores } from './ignores.ts';

describe('actionlintIgnores', () => {
  it('lists the patterns ignored under each path', () => {
    const content = [
      'self-hosted-runner:',
      '  labels: [gpu]',
      'paths:',
      '  .github/workflows/**/*.yml:',
      "    ignore: ['shellcheck reported issue']",
    ].join('\n');
    expect(actionlintIgnores.entries(content, '.github/actionlint.yaml')).toEqual([
      'paths..github/workflows/**/*.yml.ignore: shellcheck reported issue',
    ]);
  });
});

describe('zizmorIgnores', () => {
  it('lists ignored locations and disabled audits', () => {
    const content = [
      'rules:',
      '  unpinned-uses:',
      '    ignore: [ci.yml:12]',
      '  artipacked:',
      '    disable: true',
      '  excessive-permissions:',
      '    config: {}',
    ].join('\n');
    expect(zizmorIgnores.entries(content, 'zizmor.yml')).toEqual([
      'rules.unpinned-uses.ignore: ci.yml:12',
      'rules.artipacked.disable',
    ]);
  });
});
