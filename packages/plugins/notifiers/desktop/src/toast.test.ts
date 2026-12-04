import type { NotificationItem } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { platformOf, toastScript } from './commands.ts';
import { toastOf } from './toast.ts';

const item = (n: number, text = 'needs a person'): NotificationItem => ({
  ...{ key: `k${n}`, reason: 'escalation', repo: 'o/r', subject: `pull/${n}` },
  ...{ text, at: '2026-11-30T09:00:00.000Z' },
});

describe('toastOf', () => {
  it('lists three items and counts the rest', () => {
    const items = Array.from({ length: 5 }, (_, index) => item(index + 1));
    const toast = toastOf({ title: 'tolva: 5 things need you', digest: true, items });
    expect(toast.body.split('\n')).toEqual([
      ...['o/r pull/1: needs a person', 'o/r pull/2: needs a person'],
      ...['o/r pull/3: needs a person', '…and 2 more'],
    ]);
  });

  it('drops control characters and markup from the text, clipping it', () => {
    const toast = toastOf({
      title: 't',
      digest: false,
      items: [item(1, `<b>x</b>\u0007${'y'.repeat(400)}`)],
    });
    expect(toast.body.startsWith('o/r pull/1:  b x /b  y')).toBe(true);
    expect(toast.body).toHaveLength(300);
  });
});

describe('toastScript', () => {
  it('carries the text in base64 only, so quotes cannot end the script string', () => {
    const script = toastScript({ title: "it's", body: "'); Remove-Item C:\\ #" });
    expect(script).not.toContain('Remove-Item');
    expect(script).toContain(Buffer.from("it's").toString('base64'));
  });
});

describe('platformOf', () => {
  it.each([
    ['linux', {}, 'linux'],
    ['linux', { WSL_DISTRO_NAME: 'Ubuntu' }, 'wsl'],
    ['linux', { WSL_INTEROP: '/run/WSL/1_interop' }, 'wsl'],
    ['darwin', { WSL_DISTRO_NAME: 'Ubuntu' }, 'darwin'],
  ] as const)('%s with %o is %s', (platform, env, expected) => {
    expect(platformOf(platform, env)).toBe(expected);
  });
});
