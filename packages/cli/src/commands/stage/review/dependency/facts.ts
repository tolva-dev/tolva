import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { DependencyUpdate, ModelFinding, UpstreamSummary } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { gitOrUndefined } from '../../../../runtime/git/git.ts';

const run = promisify(execFile);
const maxDiff = 120_000;
const installHooks = ['preinstall', 'install', 'postinstall', 'prepare'];

export interface DependencyFacts {
  update: DependencyUpdate;
  upstreamDiff: string;
  notes: string[];
  usage: string[];
  findings: ModelFinding[];
}

export type Runner = (command: string, args: string[]) => Promise<string>;

export const defaultRunner: Runner = async (command, args) =>
  (await run(command, args, { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 })).stdout;

export async function gatherFacts(
  update: DependencyUpdate,
  root: string,
  head: string,
  forge: Forge,
  runner: Runner,
) {
  const usage = await usageOf(update, root, head);
  const base = { update, usage };
  if (update.ecosystem === 'github-actions')
    return { ...base, ...(await actionFacts(update, forge)) };
  return { ...base, ...(await npmFacts(update, runner)) };
}

export function upstreamSummary({
  update,
  upstreamDiff,
  notes,
  usage,
}: DependencyFacts): UpstreamSummary {
  const { name, ecosystem, from, to } = update;
  const diffLines = upstreamDiff.split('\n').length;
  return { name, ecosystem, from, to, notes, references: usage.length, diffLines };
}

async function npmFacts({ name, from, to }: DependencyUpdate, runner: Runner) {
  const view = async (version: string, field: string) =>
    JSON.parse(
      (await runner('npm', ['view', `${name}@${version}`, field, '--json']).catch(() => '')) ||
        '{}',
    ) as Record<string, string>;
  const [diff, beforeScripts, afterScripts, beforeDeps, afterDeps] = await Promise.all([
    runner('npm', ['diff', `--diff=${name}@${from}`, `--diff=${name}@${to}`]).catch(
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
  return { upstreamDiff: truncate(diff), notes, findings };
}

async function actionFacts({ name, from, to }: DependencyUpdate, forge: Forge) {
  const [owner, repo] = name.split('/');
  const files = await forge.compare(`${owner}/${repo}`, from, to).catch(() => undefined);
  const diff = files
    ? files.map((f) => `--- ${f.filename}\n${f.patch ?? '(binary or too large)'}`).join('\n')
    : 'compare failed';
  return { upstreamDiff: truncate(diff), notes: [], findings: [] };
}

async function usageOf(
  { ecosystem, name }: DependencyUpdate,
  root: string,
  head: string,
): Promise<string[]> {
  const needles =
    ecosystem === 'npm' ? [`'${name}'`, `"${name}"`, `'${name}/`, `"${name}/`] : [`${name}@`];
  const args = [
    'grep',
    '-n',
    '-F',
    ...needles.flatMap((needle) => ['-e', needle]),
    head,
    '--',
    ':!*lock*',
    ':!**/package.json',
  ];
  const output = (await gitOrUndefined(root, args)) ?? '';
  return output
    .split('\n')
    .filter(Boolean)
    .slice(0, 50)
    .map((line) => line.replace(`${head}:`, ''));
}

function installHookFinding(name: string, hook: string, script: string): ModelFinding {
  return {
    path: `upstream:${name}/package.json`,
    severity: 'high',
    title: `Adds or changes a ${hook} script`,
    reasoning: `The new version runs \`${script}\` when installed. Install scripts run with the installing user's rights and are a common supply-chain attack vector; confirm it is expected.`,
  };
}

function truncate(text: string): string {
  return text.length <= maxDiff ? text : `${text.slice(0, maxDiff)}\n... (diff truncated)`;
}
