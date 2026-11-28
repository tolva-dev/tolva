import { spawnSync } from 'node:child_process';
import type { System } from './command.ts';

export const system: System = {
  nodeVersion: process.versions.node,
  commandExists: (name) => !spawnSync(name, ['--version'], { stdio: 'ignore' }).error,
};
