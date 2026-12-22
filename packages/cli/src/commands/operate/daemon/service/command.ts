import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { daemonStatusPath, readDaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { processAlive } from '@tolva/runtime/daemon/process.ts';
import { installService, type InstallDependencies, type InstalledService } from './install.ts';
import { serviceSpec } from './spec.ts';

/** How this process was started, which the service repeats. */
export interface Started {
  execPath: string;
  execArgv: readonly string[];
  argv: readonly string[];
  platform: NodeJS.Platform;
}

/**
 * `--install-service`: writes the user service that runs this invocation of the daemon (or, under
 * `--dry-run`, shows it), and says what to run next, draining a daemon already running first.
 */
export async function serviceCommand(
  ctx: CommandContext,
  started: Started = process,
  install?: InstallDependencies,
): Promise<InstalledService> {
  const { execPath, execArgv, argv } = started;
  const spec = serviceSpec({ ...ctx, execPath, execArgv, script: argv[1] ?? '' });
  const options = { platform: started.platform, env: ctx.env, dryRun: ctx.dryRun };
  const service = await installService(spec, options, install);
  const status = await readDaemonStatus(daemonStatusPath(ctx.env, ctx.home));
  const running = status && status.state !== 'stopped' && processAlive(status.pid);
  const drain = running ? [`tolva operate:daemon --drain  # stops daemon ${status.pid} first`] : [];
  return { ...service, next: [...drain, ...service.next] };
}

/** The unit's path, its content under `--dry-run`, and the commands to run next. */
export function renderService(service: InstalledService): string {
  const head = service.written
    ? `Wrote the ${service.supervisor} service ${service.path}`
    : `Would write the ${service.supervisor} service ${service.path}:\n\n${service.content}`;
  return [head, 'Next:', ...service.next.map((line) => `  ${line}`)].join('\n');
}
