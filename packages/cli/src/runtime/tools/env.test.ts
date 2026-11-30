import { describe, expect, it } from 'vitest';
import { toolEnv } from './env.ts';

describe('toolEnv', () => {
  it('drops forge credentials and PATH entries inside the repository or relative', () => {
    const env = toolEnv(
      {
        PATH: '/usr/bin:/repo/node_modules/.bin:./bin:/repo:/home/me/.local/bin:/repository',
        GH_TOKEN: 'secret',
        HOME: '/home/me',
      },
      ['/repo'],
    );
    expect(env).toEqual({ PATH: '/usr/bin:/home/me/.local/bin:/repository', HOME: '/home/me' });
  });

  it('leaves an environment without PATH as it is', () => {
    expect(toolEnv({ HOME: '/home/me' }, ['/repo'])).toEqual({ HOME: '/home/me' });
  });
});
