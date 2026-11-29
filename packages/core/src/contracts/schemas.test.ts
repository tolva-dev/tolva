import { describe, expect, it } from 'vitest';
import { envelope, jsonSchema, schemaNames, signal, task } from '../index.ts';

describe('signal', () => {
  it('accepts a signal without a location', () => {
    const parsed = signal.parse({
      rule: 'license/incompatible-dependency',
      module: 'license',
      severity: 'high',
      target: { kind: 'package', id: 'pkg:npm/foo@1.2.0' },
      location: null,
      message: 'foo is GPL-3.0',
      value: { license: 'GPL-3.0' },
      fingerprint: '3f9c',
      fixable: 'agent',
    });
    expect(parsed.fixable).toBe('agent');
  });

  it('rejects an unknown severity', () => {
    expect(signal.safeParse({ severity: 'urgent' }).success).toBe(false);
  });
});

describe('task', () => {
  it('discriminates by origin', () => {
    const parsed = task.parse({ origin: 'signal', repo: 'o/r', fingerprints: ['a'] });
    expect(parsed.origin).toBe('signal');
  });
});

describe('envelope', () => {
  it('requires a namespaced schema name', () => {
    const base = { result: {}, effects: [], errors: [] };
    expect(envelope.safeParse({ ...base, schema: 'tolva.quality.check/v1' }).success).toBe(true);
    expect(envelope.safeParse({ ...base, schema: 'check' }).success).toBe(false);
  });
});

describe('jsonSchema', () => {
  it.each(schemaNames)('generates a JSON schema for %s', (name) => {
    expect(jsonSchema(name)).toHaveProperty('$schema');
  });
});
