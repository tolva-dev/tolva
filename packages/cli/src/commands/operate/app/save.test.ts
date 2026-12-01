import { describe, expect, it } from 'vitest';
import { withSection } from './save.ts';

const settings = { app: { id: 42, privateKeyPath: '/k.pem' } };
const written = 'forges:\n  github:\n    app:\n      id: 42\n      privateKeyPath: /k.pem\n';

describe('withSection', () => {
  it.each([
    ['an empty config', '', written],
    ['a deprecated section, which it moves', 'github:\n  app:\n    id: 1\n', written],
    [
      'other keys of a deprecated section',
      'github:\n  app:\n    id: 1\n  other: true\n',
      `github:\n  other: true\n${written}`,
    ],
  ])('writes forges.<id> into %s', (_, source, expected) => {
    expect(withSection(source, 'github', settings)).toBe(expected);
  });

  it('leaves a top-level section that is not a deprecated forge section', () => {
    expect(withSection('tools:\n  fetch: true\n', 'tools', { fetch: false })).toBe(
      'tools:\n  fetch: true\nforges:\n  tools:\n    fetch: false\n',
    );
  });
});
