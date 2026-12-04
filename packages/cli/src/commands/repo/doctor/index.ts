import type { Identity } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadPurpose, purposePath } from '../../../runtime/config/purpose.ts';
import { originProbe, type IdentityProbe } from './identity.ts';
import { checkFixTools } from './tools.ts';
import { checkModuleTools } from './module-tools.ts';
import { checkRecipes } from './recipes.ts';
import { checkRegistryLookups } from './registries.ts';
import { checkStorage } from './storage.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { legacyForgeSections } from '../../../runtime/forge/settings.ts';

export interface Check {
  id: string;
  /** A warning is reported without failing doctor. */
  status: 'ok' | 'warning' | 'problem';
  detail: string;
  fix?: string;
}

export interface DoctorResult {
  checks: Check[];
  /** Who tolva acts as on the origin repository, when it could be resolved. */
  identity?: Identity;
}

const minimumNodeMajor = 24;

export const doctor = doctorCommand();

/** Diagnoses the machine, including the tools modules require (`System.tools`). */
export function doctorCommand(probe: IdentityProbe = originProbe()): Command<DoctorResult> {
  return {
    name: 'repo:doctor',
    aliases: [],
    scope: 'read',
    summary: 'Diagnose the tools, configuration, access, and disk use tolva needs',
    options: {},
    acceptsConfigIssues: true,
    async run(context) {
      const [purpose, fixTools, moduleTools, recipes, storage, { check: access, identity }] =
        await Promise.all([
          checkPurpose(context),
          checkFixTools(context),
          checkModuleTools(context, toolSource(context, context.cwd)),
          checkRecipes(context),
          checkStorage(context),
          probe(context),
        ]);
      const checks = [
        checkNode(context),
        checkGit(context),
        ...checkConfig(context),
        ...recipes,
        ...purpose,
        ...fixTools,
        ...moduleTools,
        checkRegistryLookups(context),
        ...storage,
      ];
      const all = [...checks, access];
      const failed = all.some((check) => check.status === 'problem');
      return {
        result: { checks: all, ...(identity && { identity }) },
        effects: [],
        exitCode: failed ? exitCodes.negative : exitCodes.ok,
      };
    },
    render: ({ checks }) => checks.map(renderCheck).join('\n'),
  };
}

function checkNode({ system }: CommandContext): Check {
  const major = Number(system.nodeVersion.split('.')[0]);
  if (major >= minimumNodeMajor) return { id: 'node', status: 'ok', detail: system.nodeVersion };
  const fix = `Install Node.js ${minimumNodeMajor} or later`;
  return { id: 'node', status: 'problem', detail: system.nodeVersion, fix };
}

function checkGit({ system }: CommandContext): Check {
  if (system.commandExists('git')) return { id: 'git', status: 'ok', detail: 'found' };
  return { id: 'git', status: 'problem', detail: 'not found', fix: 'Install git' };
}

function checkConfig({ config }: CommandContext): Check[] {
  const deprecated = legacyForgeSections(config.owner).map(deprecatedSection);
  if (config.issues.length === 0)
    return [{ id: 'config', status: 'ok', detail: 'valid' }, ...deprecated];
  const problems = config.issues.map((issue) => ({
    id: 'config',
    status: 'problem' as const,
    detail: `${issue.path}: ${issue.message}`,
    fix: 'Correct the file or remove it',
  }));
  return [...problems, ...deprecated];
}

function deprecatedSection(id: string): Check {
  return {
    id: 'config',
    status: 'warning',
    detail: `owner config: the top-level ${id}: section is deprecated`,
    fix: `Move it under forges.${id}, or run operate:app again`,
  };
}

async function checkPurpose({ cwd }: CommandContext): Promise<Check[]> {
  const purpose = await loadPurpose(nodeFileSystem(cwd));
  if (!purpose)
    return [{ id: 'purpose', status: 'ok', detail: 'not written; every quality uses normal' }];
  if (purpose.issues.length === 0) return [{ id: 'purpose', status: 'ok', detail: 'valid' }];
  return purpose.issues.map((issue) => ({
    id: 'purpose',
    status: 'problem',
    detail: `${purposePath}: ${issue}`,
    fix: 'Correct the purpose file',
  }));
}

function renderCheck(check: Check): string {
  const fix = check.fix ? ` (${check.fix})` : '';
  return `${check.status.padEnd(9)}${check.id.padEnd(9)}${check.detail}${fix}`;
}
