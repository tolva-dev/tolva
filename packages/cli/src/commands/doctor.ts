import { exitCodes, type Command, type CommandContext } from '../command.ts';
import { nodeFileSystem } from '../filesystem.ts';
import { loadPurpose, purposePath } from '../purpose.ts';

export interface Check {
  id: string;
  status: 'ok' | 'problem';
  detail: string;
  fix?: string;
}

const minimumNodeMajor = 24;

export const doctor: Command<{ checks: Check[] }> = {
  name: 'repo:doctor',
  aliases: [],
  scope: 'read',
  summary: 'Diagnose the tools, configuration, and access tolva needs',
  options: {},
  acceptsConfigIssues: true,
  async run(context) {
    const purpose = await checkPurpose(context);
    const checks = [checkNode(context), checkGit(context), ...checkConfig(context), ...purpose];
    const failed = checks.some((check) => check.status === 'problem');
    return {
      result: { checks },
      effects: [],
      exitCode: failed ? exitCodes.negative : exitCodes.ok,
    };
  },
  render: ({ checks }) => checks.map(renderCheck).join('\n'),
};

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
  if (config.issues.length === 0) return [{ id: 'config', status: 'ok', detail: 'valid' }];
  return config.issues.map((issue) => ({
    id: 'config',
    status: 'problem',
    detail: `${issue.path}: ${issue.message}`,
    fix: 'Correct the file or remove it',
  }));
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
