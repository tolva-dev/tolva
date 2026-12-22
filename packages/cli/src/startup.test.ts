import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const main = fileURLToPath(new URL('./main.ts', import.meta.url));

/** Prints every module URL the process loaded to stderr when it exits. */
const loadedModules = [
  "import { registerHooks } from 'node:module';",
  'const urls = [];',
  'registerHooks({ load: (url, context, next) => (urls.push(url), next(url, context)) });',
  "process.on('exit', () => process.stderr.write(urls.join('\\n')));",
].join('\n');

async function modulesLoadedBy(args: string[]): Promise<string[]> {
  const hook = `data:text/javascript,${encodeURIComponent(loadedModules)}`;
  const env = { ...process.env, NODE_DISABLE_COMPILE_CACHE: '1' };
  const argv = ['--import', hook, main, ...args];
  const { stderr } = await promisify(execFile)(process.execPath, argv, { env });
  return stderr.split('\n');
}

describe('CLI startup', () => {
  it('prints help without loading any plugin', async () => {
    const plugins = (await modulesLoadedBy(['--help'])).filter((url) =>
      url.includes('/packages/plugins/'),
    );
    expect(plugins).toEqual([]);
  }, 30_000);
});
