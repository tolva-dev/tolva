import { supervisors, type Supervisor } from '@tolva/runtime/daemon/status-file.ts';
import { launchdLabel } from './launchd.ts';

/**
 * Pure: the service manager that runs this process: the one the installed unit names in
 * `TOLVA_SUPERVISOR`, else systemd when it started the process (`INVOCATION_ID`), else launchd
 * when this daemon's agent did; null when none does.
 */
export function supervisorOf(env: Record<string, string | undefined>): Supervisor | null {
  const named = supervisors.find((each) => each === env.TOLVA_SUPERVISOR);
  if (named) return named;
  if (env.INVOCATION_ID) return 'systemd';
  return env.XPC_SERVICE_NAME === launchdLabel ? 'launchd' : null;
}
