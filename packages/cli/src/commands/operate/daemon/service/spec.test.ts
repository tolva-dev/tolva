import { describe, expect, it } from 'vitest';
import { serviceSpec } from './spec.ts';

const sources = {
  home: '/home/u',
  cwd: '/src/tolva',
  execPath: '/usr/bin/node',
  execArgv: ['--max-old-space-size=4096'],
  script: '/src/tolva/packages/cli/src/main.ts',
};

describe('serviceSpec', () => {
  it('runs this invocation again with its daemon options, and none of the install ones', () => {
    const values = {
      'install-service': true,
      loops: 'review,land',
      health: '7878',
      'self-update': true,
      once: true,
      drain: false,
    };
    const env = {
      PATH: '/usr/bin',
      GITHUB_TOKEN: 'ghp_secret',
      TOLVA_TMP: '/t',
      XDG_STATE_HOME: '',
    };
    expect(serviceSpec({ ...sources, values, env })).toEqual({
      program: '/usr/bin/node',
      args: [
        '--max-old-space-size=4096',
        '/src/tolva/packages/cli/src/main.ts',
        'operate:daemon',
        '--loops',
        'review,land',
        '--health',
        '7878',
        '--self-update',
      ],
      cwd: '/src/tolva',
      env: { PATH: '/usr/bin', TOLVA_TMP: '/t' },
      envFile: '/home/u/.config/tolva/env',
      home: '/home/u',
    });
  });

  it.each([
    ['the owner names one', { 'env-file': '/secrets/tolva.env' }, {}, '/secrets/tolva.env'],
    ['the config home moved', {}, { XDG_CONFIG_HOME: '/cfg' }, '/cfg/tolva/env'],
  ])('reads secrets from the env file %s', (_name, values, env, expected) => {
    expect(serviceSpec({ ...sources, values, env }).envFile).toBe(expected);
  });
});
