import { describe, expect, it } from 'vitest';
import { fakeIo } from '../cli/io.fixtures.ts';
import { loadConfig } from './config.ts';

const owner = '/home/user/.config/tolva/config.yml';
const repo = '/work/.tolva/config.yml';

const notifications = [
  'notifications:',
  '  digest: daily',
  "  at: '08:30'",
  "  quiet: { from: '22:00', to: '07:00' }",
  '  timeZone: Asia/Tokyo',
  '  channels:',
  '    - { notifier: webhook, url: https://hooks.example/t, secret: s3cret }',
  '    - { notifier: slack, name: team, url: https://hooks.slack.example/x }',
  '',
].join('\n');

describe('notifications config', () => {
  it('reads channels and the schedule from the owner config', async () => {
    const config = await loadConfig(fakeIo({ [owner]: notifications }));
    expect(config.issues).toEqual([]);
    expect(config.owner?.notifications).toEqual({
      ...{ digest: 'daily', at: '08:30', quiet: { from: '22:00', to: '07:00' } },
      timeZone: 'Asia/Tokyo',
      channels: [
        { notifier: 'webhook', url: 'https://hooks.example/t', secret: 's3cret' },
        { notifier: 'slack', name: 'team', url: 'https://hooks.slack.example/x' },
      ],
    });
  });

  it('is not accepted in a repository config', async () => {
    const config = await loadConfig(fakeIo({ [repo]: notifications }));
    expect(config.repo).toBeUndefined();
    expect(config.issues[0]?.path).toBe(repo);
  });

  it.each([
    ['a time that is not HH:MM', "notifications: { at: '9am' }\n"],
    ['an unknown time zone', 'notifications: { timeZone: Mars/Olympus }\n'],
    ['a channel without a notifier', 'notifications: { channels: [{ url: x }] }\n'],
  ])('rejects %s', async (_name, text) => {
    expect((await loadConfig(fakeIo({ [owner]: text }))).issues).toHaveLength(1);
  });
});
