import { describe, expect, it } from 'vitest';
import { pypiReleaseHistory } from './release-history.ts';

const file = (time: string) => ({ upload_time_iso_8601: time, yanked: false });

describe('pypiReleaseHistory', () => {
  it('dates each version by its earliest upload and names info.version the latest', () => {
    const body = {
      info: { version: '2.32.3' },
      releases: {
        '2.31.0': [file('2023-05-22T15:12:44.175Z'), file('2023-05-22T15:12:42.313Z')],
        '2.32.3': [file('2024-05-29T15:37:47.027Z')],
        '3.0.0.dev0': [],
      },
    };
    expect(pypiReleaseHistory.read(body)).toEqual({
      latest: '2.32.3',
      dates: { '2.31.0': '2023-05-22T15:12:42.313Z', '2.32.3': '2024-05-29T15:37:47.027Z' },
    });
  });

  it('rejects a document without releases', () => {
    expect(() => pypiReleaseHistory.read({ info: { version: '1.0' } })).toThrow(/no releases/);
  });

  it('asks the JSON API over https', () => {
    expect(pypiReleaseHistory.url('zope.interface')).toBe(
      'https://pypi.org/pypi/zope.interface/json',
    );
  });
});
