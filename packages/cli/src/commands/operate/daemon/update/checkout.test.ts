import { describe, expect, it } from 'vitest';
import { checkoutUpdate } from './checkout.ts';
import { fakeExec } from './exec.fixtures.ts';

const config = [
  'daemon:',
  '  rebuild:',
  '    - { when: [pnpm-lock.yaml, "**/package.json"], run: pnpm install --frozen-lockfile }',
  '    - { when: ["crates/**"], run: cargo install --locked --path crates/tolva-metrics }',
].join('\n');

const found = {
  'git fetch --quiet origin': '',
  'git rev-parse --abbrev-ref origin/HEAD': 'origin/main\n',
  'git rev-parse HEAD': 'aaa\n',
  'git rev-parse origin/main': 'bbb\n',
  'git merge-base --is-ancestor HEAD bbb': '',
  'git status --porcelain --untracked-files=no': '',
};

const moving = {
  ...found,
  'git symbolic-ref -q HEAD': new Error('detached'),
  'git diff --name-only aaa bbb': 'pnpm-lock.yaml\npackages/cli/src/main.ts\n',
  'git show bbb:.tolva/config.yml': config,
  'git checkout --quiet --detach bbb': '',
};

describe('checkoutUpdate', () => {
  it('finds nothing while the checkout is at the default branch', async () => {
    const { exec } = fakeExec({ ...found, 'git rev-parse origin/main': 'aaa\n' });
    expect(await checkoutUpdate('/src', exec)()).toBeUndefined();
  });

  it.each([
    [
      'has commits of its own',
      { 'git merge-base --is-ancestor HEAD bbb': new Error('no') },
      'has commits',
    ],
    [
      'has local changes',
      { 'git status --porcelain --untracked-files=no': ' M a.ts\n' },
      'local changes',
    ],
  ])('leaves a checkout alone that %s', async (_name, answers, reason) => {
    const { exec } = fakeExec({ ...found, ...answers });
    expect(await checkoutUpdate('/src', exec)()).toContain(reason);
  });

  it('moves a detached checkout to the new commit and runs the steps for what changed', async () => {
    const { exec, calls } = fakeExec({ ...moving, 'sh -c pnpm install --frozen-lockfile': '' });
    const update = await checkoutUpdate('/src', exec)();
    if (typeof update !== 'object') throw new Error('no update');
    expect(update).toMatchObject({ from: 'aaa', to: 'bbb' });
    await update.apply();
    expect(calls.slice(-2)).toEqual([
      'git checkout --quiet --detach bbb',
      'sh -c pnpm install --frozen-lockfile',
    ]);
  });

  it('fast-forwards a branch, and moves back when a step fails', async () => {
    const { exec, calls } = fakeExec({
      ...moving,
      'git symbolic-ref -q HEAD': 'refs/heads/main\n',
      'git reset --quiet --keep bbb': '',
      'git reset --quiet --keep aaa': '',
      'sh -c pnpm install --frozen-lockfile': new Error('no network'),
    });
    const update = await checkoutUpdate('/src', exec)();
    if (typeof update !== 'object') throw new Error('no update');
    await expect(update.apply()).rejects.toThrow('no network');
    expect(
      calls
        .filter((call) => !call.startsWith('git show') && !call.startsWith('git diff'))
        .slice(-4),
    ).toEqual([
      'git reset --quiet --keep bbb',
      'sh -c pnpm install --frozen-lockfile',
      'git reset --quiet --keep aaa',
      'sh -c pnpm install --frozen-lockfile',
    ]);
  });
});
