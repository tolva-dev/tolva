import { mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { Supervisor } from '@tolva/runtime/daemon/status-file.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { launchdNext, launchdPlist, launchdPlistPath } from './launchd.ts';
import type { ServiceSpec } from './spec.ts';
import { systemdNext, systemdUnit, systemdUnitPath } from './systemd.ts';

/** What `--install-service` wrote, or would write under `--dry-run`, and what the owner runs next. */
export interface InstalledService {
  supervisor: Supervisor;
  path: string;
  content: string;
  written: boolean;
  next: string[];
}

export interface InstallDependencies {
  write(path: string, content: string): Promise<void>;
  /** The environment file's permission bits; undefined when it does not exist. */
  mode(path: string): Promise<number | undefined>;
}

const defaults: InstallDependencies = {
  write: async (path, content) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, { mode: 0o644 });
  },
  mode: (path) =>
    stat(path).then(
      (stats) => stats.mode & 0o777,
      () => undefined,
    ),
};

/** The service manager of a platform: systemd on Linux (WSL included), launchd on macOS. */
export function supervisorFor(platform: NodeJS.Platform): Supervisor {
  if (platform === 'linux') return 'systemd';
  if (platform === 'darwin') return 'launchd';
  throw new CliError(
    `--install-service supports Linux (systemd) and macOS (launchd), not ${platform}`,
  );
}

/** Writes the user service for this platform; the owner enables it with the commands in `next`. */
export async function installService(
  spec: ServiceSpec,
  options: { platform: NodeJS.Platform; env: Record<string, string | undefined>; dryRun: boolean },
  dependencies: InstallDependencies = defaults,
): Promise<InstalledService> {
  const supervisor = supervisorFor(options.platform);
  const systemd = supervisor === 'systemd';
  const path = systemd ? systemdUnitPath(options.env, spec.home) : launchdPlistPath(spec.home);
  const content = systemd ? systemdUnit(spec) : launchdPlist(spec);
  if (!options.dryRun) await dependencies.write(path, content);
  const envNote = envFileNote(spec.envFile, await dependencies.mode(spec.envFile));
  const next = [...envNote, ...(systemd ? systemdNext(path) : launchdNext(path))];
  return { supervisor, path, content, written: !options.dryRun, next };
}

/** Pure: what to tell the owner about the environment file: create it, or close it to others. */
export function envFileNote(path: string, mode: number | undefined): string[] {
  if (mode === undefined)
    return [`# put tokens such as GITHUB_TOKEN=... in ${path} (KEY=value lines, chmod 600)`];
  return (mode & 0o077) === 0 ? [] : [`chmod 600 ${path}  # others can read its secrets now`];
}
