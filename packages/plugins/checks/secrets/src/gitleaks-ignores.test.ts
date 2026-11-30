import { describe, expect, it } from 'vitest';
import { gitleaksAllowlists, gitleaksIgnoreFile } from './gitleaks-ignores.ts';

describe('gitleaksIgnoreFile', () => {
  it('lists each fingerprint line', () => {
    const content = '# known\nabc:src/a.ts:aws-key:3\n\ndef:b.env:generic-api-key:1\n';
    expect(gitleaksIgnoreFile.entries(content, '.gitleaksignore')).toEqual([
      'abc:src/a.ts:aws-key:3',
      'def:b.env:generic-api-key:1',
    ]);
  });
});

describe('gitleaksAllowlists', () => {
  it('lists allow list items and disabled rules, not descriptions', () => {
    const content = [
      '[extend]',
      'useDefault = true',
      'disabledRules = ["generic-api-key"]',
      '[[allowlists]]',
      'description = "fixtures"',
      'paths = ["fixtures/", "test/.*"]',
      '[[rules.allowlists]]',
      'stopwords = ["example"]',
    ].join('\n');
    expect(gitleaksAllowlists.entries(content, '.gitleaks.toml')).toEqual([
      'extend.disabledRules: generic-api-key',
      'allowlists.paths: fixtures/',
      'allowlists.paths: test/.*',
      'rules.allowlists.stopwords: example',
    ]);
  });
});
