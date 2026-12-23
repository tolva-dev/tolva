import { parseRepoConfig } from '@tolva/runtime/config/config.ts';
import type { Exec } from './exec.ts';
import { rebuildSteps, runSteps } from './rebuild.ts';
import type { FindUpdate } from './update.ts';

/**
 * An update of the checkout the daemon runs from: the default branch moved past its HEAD, which
 * it fast-forwards to, then runs the new commit's `daemon.rebuild` steps for what changed. A
 * checkout with local changes or commits of its own is left alone.
 */
export function checkoutUpdate(root: string, exec: Exec): FindUpdate {
  const git = (...args: string[]) => exec('git', args, root).then((out) => out.trim());
  return async () => {
    await git('fetch', '--quiet', 'origin');
    const branch = await git('rev-parse', '--abbrev-ref', 'origin/HEAD').catch(() => 'origin/main');
    const [from, to] = await Promise.all([git('rev-parse', 'HEAD'), git('rev-parse', branch)]);
    if (from === to) return undefined;
    const ahead = await git('merge-base', '--is-ancestor', 'HEAD', to).then(
      () => false,
      () => true,
    );
    if (ahead) return `${root} has commits ${branch} does not; not updating it`;
    if ((await git('status', '--porcelain', '--untracked-files=no')) !== '')
      return `${root} has local changes; not updating it`;
    return { from, to, apply: () => moveTo(git, exec, root, { from, to }) };
  };
}

type Git = (...args: string[]) => Promise<string>;

async function moveTo(
  git: Git,
  exec: Exec,
  root: string,
  { from, to }: { from: string; to: string },
) {
  const detached = await git('symbolic-ref', '-q', 'HEAD').then(
    () => false,
    () => true,
  );
  const move = (commit: string) =>
    detached
      ? git('checkout', '--quiet', '--detach', commit)
      : git('reset', '--quiet', '--keep', commit);
  const changed = (await git('diff', '--name-only', from, to)).split('\n').filter(Boolean);
  const config = parseRepoConfig(
    await git('show', `${to}:.tolva/config.yml`).catch(() => undefined),
    to,
  );
  const steps = rebuildSteps(config.value?.daemon?.rebuild ?? [], changed);
  await move(to);
  try {
    await runSteps(steps, root, exec);
  } catch (error) {
    await move(from);
    await runSteps(steps, root, exec).catch(() => undefined);
    throw error;
  }
}
