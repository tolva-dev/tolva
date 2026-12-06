import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { migrate } from './run-log-schema.ts';

const versionOf = (db: DatabaseSync) => db.prepare('pragma user_version').get()?.user_version;

describe('migrate', () => {
  it('brings a new log to the current version once', () => {
    const db = new DatabaseSync(':memory:');
    migrate(db);
    migrate(db);
    expect(versionOf(db)).toBe(1);
  });

  it('rolls a failing step back and leaves the version where it was', () => {
    const db = new DatabaseSync(':memory:');
    db.exec('create table events (seq integer)');
    expect(() => migrate(db)).toThrow(/already exists/);
    expect(versionOf(db)).toBe(0);
    expect(db.isTransaction).toBe(false);
  });
});
