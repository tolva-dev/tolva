import type { ServiceSpec } from './spec.ts';

/** A daemon run from a checkout with a health port, its PATH, and the default env file. */
export const spec: ServiceSpec = {
  program: '/usr/bin/node',
  args: [
    '/src/tolva/packages/cli/src/main.ts',
    'operate:daemon',
    '--health',
    '7878',
    '--self-update',
  ],
  cwd: '/src/tolva',
  env: { PATH: '/home/u/.cargo/bin:/usr/bin', XDG_STATE_HOME: '/home/u/state' },
  envFile: '/home/u/.config/tolva/env',
  home: '/home/u',
};
