import { describe, expect, it } from 'vitest';
import { spec } from './service.fixtures.ts';
import { systemdUnit, systemdUnitPath } from './systemd.ts';

describe('systemdUnit', () => {
  it('runs the daemon, restarts it on failure, and keeps secrets in the env file', () => {
    expect(systemdUnit(spec)).toBe(
      [
        '# Written by `tolva operate:daemon --install-service`; run it again to rewrite this file.',
        '[Unit]',
        'Description=tolva daemon',
        'After=network-online.target',
        'Wants=network-online.target',
        '',
        '[Service]',
        'Type=simple',
        'WorkingDirectory=/src/tolva',
        'Environment=PATH=/home/u/.cargo/bin:/usr/bin',
        'Environment=XDG_STATE_HOME=/home/u/state',
        'Environment=TOLVA_SUPERVISOR=systemd',
        'EnvironmentFile=-/home/u/.config/tolva/env',
        'ExecStart=/usr/bin/node /src/tolva/packages/cli/src/main.ts operate:daemon --health 7878 --self-update',
        'Restart=on-failure',
        'RestartSec=30',
        '# SIGTERM drains: running work finishes or passes its deadline, and nothing new starts.',
        'KillSignal=SIGTERM',
        'TimeoutStopSec=3h',
        '',
        '[Install]',
        'WantedBy=default.target',
        '',
      ].join('\n'),
    );
  });

  it('quotes words with spaces and escapes specifiers and variables', () => {
    const odd = {
      ...spec,
      program: '/opt/my node/bin/node',
      args: ['--loops', '100%', 'a$b'],
      cwd: '/src/my tolva',
      env: { PATH: '/a "b"' },
    };
    const lines = systemdUnit(odd).split('\n');
    expect(lines).toContain('WorkingDirectory="/src/my tolva"');
    expect(lines).toContain('Environment="PATH=/a \\"b\\""');
    expect(lines).toContain('ExecStart="/opt/my node/bin/node" --loops "100%%" a$$b');
  });

  it('goes in the user units of the config home', () => {
    expect(systemdUnitPath({}, '/home/u')).toBe('/home/u/.config/systemd/user/tolva.service');
    expect(systemdUnitPath({ XDG_CONFIG_HOME: '/c' }, '/home/u')).toBe(
      '/c/systemd/user/tolva.service',
    );
  });
});
