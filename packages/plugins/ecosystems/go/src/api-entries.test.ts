import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { packageFiles } from './api-entries.ts';

describe('packageFiles', () => {
  it('takes the files of importable packages', async () => {
    const fs = memoryFs({
      'store/store.go': 'package store\n',
      'store/store_test.go': 'package store\n',
      'internal/cache/cache.go': 'package cache\n',
      'cmd/app/main.go': '// Command app.\npackage main\n',
    });
    expect(await packageFiles(fs)).toEqual(['store/store.go']);
  });
});
