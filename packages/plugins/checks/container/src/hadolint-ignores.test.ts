import { describe, expect, it } from 'vitest';
import { hadolintIgnores } from './hadolint-ignores.ts';

describe('hadolintIgnores', () => {
  it('lists ignored rules, trusted registries, and lowered rules', () => {
    const content = [
      'ignored: [DL3008, DL3018]',
      'trustedRegistries:',
      '  - docker.io',
      'override:',
      '  error: [DL3001]',
      '  info: [DL3002]',
    ].join('\n');
    expect(hadolintIgnores.entries(content, '.hadolint.yaml')).toEqual([
      'ignored: DL3008',
      'ignored: DL3018',
      'trustedRegistries: docker.io',
      'override.info: DL3002',
    ]);
  });

  it('lists nothing for an empty file', () => {
    expect(hadolintIgnores.entries('', '.hadolint.yaml')).toEqual([]);
  });
});
