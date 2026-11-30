import { spawnSync } from 'node:child_process';
import type { System } from './command.ts';
import { toolsAt } from '../tools/local.ts';

export const system: System = {
  nodeVersion: process.versions.node,
  commandExists: (name) => !spawnSync(name, ['--version'], { stdio: 'ignore' }).error,
  tools: toolsAt,
};
