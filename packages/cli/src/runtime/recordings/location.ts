import { join } from 'node:path';

/** Where recordings are kept: `$TOLVA_RECORDINGS`, else `recordings/` next to the run log. */
export function recordingsPath(env: Record<string, string | undefined>, home: string): string {
  return (
    env.TOLVA_RECORDINGS ??
    join(env.XDG_STATE_HOME ?? join(home, '.local', 'state'), 'tolva', 'recordings')
  );
}
