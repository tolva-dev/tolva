import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../forge/forge.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { concurrently } from './processes.fixtures.ts';
import { holdSubject, pullSubject, SubjectBusy, withSubjectLock } from './subject.ts';

const locks = async (dir: string) =>
  (await readdir(dir)).filter((name) => name.startsWith('subject-'));

async function lockedEnv() {
  return { TOLVA_TMP: await temporaryDirectory('tolva-subjects-') };
}

describe('holdSubject', () => {
  it('is re-entrant within a process and frees the subject at the last release', async () => {
    const env = await lockedEnv();
    const outer = await holdSubject('o/r#1', env);
    const inner = await holdSubject('o/r#1', env);
    await inner();
    await outer();
    await (
      await holdSubject('o/r#1', env)
    )();
  });

  it('refuses a subject another live process works on, and takes it once that ends', async () => {
    const env = await lockedEnv();
    const ready = join(env.TOLVA_TMP, 'ready');
    const module = new URL('./subject.fixtures.ts', import.meta.url);
    const other = concurrently(1, module, 'holdFor', ['o/r#7', ready, 1_500], env);
    await vi.waitFor(() => expect(existsSync(ready)).toBe(true), { timeout: 10_000 });
    const refused = await holdSubject('o/r#7', env).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(SubjectBusy);
    expect(String(refused)).toMatch(/o\/r#7 is being worked on by pid \d+/);
    await (
      await holdSubject('o/r#8', env)
    )();
    expect((await other)[0]?.code).toBe(0);
    await (
      await holdSubject('o/r#7', env)
    )();
  }, 30_000);
});

describe('withSubjectLock', () => {
  it('holds the subject of the repository the command opened, until it ends', async () => {
    const env = await lockedEnv();
    const forgeFor = async () => fakeForge();
    const result = await withSubjectLock(env, pullSubject('#5'), forgeFor, async (locked) => {
      const forge = await locked('/repo', env);
      const key = `${forge.repo.owner}/${forge.repo.name}#5`;
      expect(await locks(env.TOLVA_TMP)).toHaveLength(1);
      await (
        await holdSubject(key, env)
      )();
      return 'done';
    });
    expect(result).toBe('done');
    expect(await locks(env.TOLVA_TMP)).toEqual([]);
    expect(pullSubject('x')).toBeUndefined();
  });
});
