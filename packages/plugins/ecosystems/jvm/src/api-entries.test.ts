import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { packageSources } from './api-entries.ts';

describe('packageSources', () => {
  it('takes Java sources outside internal packages', async () => {
    const fs = memoryFs({
      'src/main/java/bank/Account.java': '',
      'src/main/java/bank/internal/Ledger.java': '',
      'build.gradle': '',
    });
    expect(await packageSources(fs)).toEqual(['src/main/java/bank/Account.java']);
  });
});
