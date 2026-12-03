import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { packageInits } from './api-entries.ts';

describe('packageInits', () => {
  it('takes every package’s __init__.py', async () => {
    const fs = memoryFs({ 'shop/__init__.py': '', 'shop/cart.py': '', 'shop/tax/__init__.py': '' });
    expect((await packageInits(fs)).sort()).toEqual(['shop/__init__.py', 'shop/tax/__init__.py']);
  });
});
