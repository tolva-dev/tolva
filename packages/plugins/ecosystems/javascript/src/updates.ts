import {
  pairedUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';

const entry = /^"(@?[\w.-]+(?:\/[\w.-]+)?)": ?"([^"]+)",?$/;
const manifestFields = new Set([
  'name',
  'version',
  'description',
  'main',
  'module',
  'types',
  'license',
  'homepage',
  'packageManager',
  'node',
  'npm',
  'pnpm',
  'yarn',
]);
const installHooks = ['preinstall', 'install', 'postinstall', 'prepare'];

/** npm packages bumped in `package.json`, diffed with `npm diff` and checked for install hooks. */
export const npmUpdates: DependencyUpdateReader = {
  ecosystem: 'npm',
  name: 'npm',
  read: (file) =>
    /(^|\/)package\.json$/.test(file.path)
      ? pairedUpdates(file, entry, 'npm', (name) => manifestFields.has(name))
      : [],
  references: (name) => [`'${name}'`, `"${name}"`, `'${name}/`, `"${name}/`],
  ignore: ['**/package.json'],
  upstream: npmUpstream,
};

async function npmUpstream({ name, from, to }: DependencyUpdate, { run }: UpstreamTools) {
  const view = async (version: string, field: string) =>
    JSON.parse(
      (await run('npm', ['view', `${name}@${version}`, field, '--json']).catch(() => '')) || '{}',
    ) as Record<string, string>;
  const [diff, beforeScripts, afterScripts, beforeDeps, afterDeps] = await Promise.all([
    run('npm', ['diff', `--diff=${name}@${from}`, `--diff=${name}@${to}`]).catch(
      (e: Error) => `npm diff failed: ${e.message}`,
    ),
    view(from, 'scripts'),
    view(to, 'scripts'),
    view(from, 'dependencies'),
    view(to, 'dependencies'),
  ]);
  const hooks = installHooks.filter(
    (hook) => afterScripts[hook] && afterScripts[hook] !== beforeScripts[hook],
  );
  const added = Object.keys(afterDeps).filter((dependency) => !(dependency in beforeDeps));
  const findings = hooks.map((hook) => installHookFinding(name, hook, afterScripts[hook] ?? ''));
  const notes = added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : [];
  return { diff, notes, findings };
}

function installHookFinding(name: string, hook: string, script: string): UpstreamFinding {
  return {
    path: `upstream:${name}/package.json`,
    severity: 'high',
    title: `Adds or changes a ${hook} script`,
    reasoning: `The new version runs \`${script}\` when installed. Install scripts run with the installing user's rights and are a common supply-chain attack vector; confirm it is expected.`,
  };
}
