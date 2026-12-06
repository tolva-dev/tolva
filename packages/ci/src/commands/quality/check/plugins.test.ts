import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCommand } from './index.ts';
import { writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

const pluginSource = (name: string, id: string) => `
export default {
  name: '${name}',
  modules: [{
    id: '${id}',
    summary: 'Says hello',
    appliesTo: () => true,
    providers: [],
    rules: [{
      id: '${id}/hello',
      summary: 'Hello signals',
      aspect: 'usability',
      severity: 'low',
      uses: [],
      detect: () => [{ rule: '${id}/hello', module: '${id}', severity: 'low', target: { kind: 'repository', id: '.' }, location: null, message: 'hello from ${name}', value: {}, fingerprint: 'h', fixable: 'none' }],
    }],
  }],
};
`;

async function check(files: Record<string, string>, config: string) {
  const root = await temporaryDirectory('tolva-plugins-');
  await writeFiles(root, files);
  const io = fakeIo({ [join(root, '.tolva/config.yml')]: config }, { cwd: root });
  const code = await run(['check', '--format', 'json'], [checkCommand([])] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

const messages = (out: string) =>
  (
    JSON.parse(out).result.aspects as { indicators: { signals: { message: string }[] }[] }[]
  ).flatMap((a) => a.indicators.flatMap((i) => i.signals.map((s) => s.message)));

describe('plugins', () => {
  it('loads plugins from repository paths, TypeScript included, and from packages', async () => {
    const files = {
      'tools/hello.ts': pluginSource('local-hello', 'hello'),
      'node_modules/tolva-plugin-greet/package.json':
        '{ "name": "tolva-plugin-greet", "type": "module", "main": "index.js" }',
      'node_modules/tolva-plugin-greet/index.js': pluginSource('tolva-plugin-greet', 'greet'),
    };
    const { code, out } = await check(files, 'plugins: [./tools/hello.ts, tolva-plugin-greet]\n');
    expect(code).toBe(0);
    expect(messages(out).toSorted()).toEqual([
      'hello from local-hello',
      'hello from tolva-plugin-greet',
    ]);
  });

  it('runs pattern rules the repository defines', async () => {
    const config = [
      'rules:',
      '  - id: no-console',
      '    summary: console.log left in source',
      '    files: "src/**/*.ts"',
      '    pattern: "console\\\\.log\\\\("',
      '    brief: Remove the debug logging.',
    ].join('\n');
    const { out } = await check(
      { 'src/a.ts': 'const a = 1;\nconsole.log(a);\n', 'src/b.ts': 'logger.info(1);\n' },
      config,
    );
    expect(messages(out)).toEqual(['console.log left in source: console.log(a);']);
  });

  it('fails clearly on missing, malformed, or clashing plugins and bad patterns', async () => {
    expect((await check({}, 'plugins: [./nope.js]\n')).err).toContain(
      'cannot load plugin ./nope.js',
    );
    expect(
      (await check({ 'bad.js': 'export default { name: "bad" };' }, 'plugins: [./bad.js]\n')).err,
    ).toContain('bad contributes nothing');
    const twice = { 'a.js': pluginSource('a', 'same'), 'b.js': pluginSource('b', 'same') };
    expect((await check(twice, 'plugins: [./a.js, ./b.js]\n')).err).toContain(
      'two modules share the id same',
    );
    const badPattern = 'rules:\n  - { id: x, summary: s, files: "*", pattern: "(" }\n';
    expect((await check({}, badPattern)).err).toContain('is not a valid regular expression');
  });
});

const agentSource = (name: string, id: string) =>
  `export default { name: '${name}', agents: [{ id: '${id}', command: '${id}', create: () => ({}) }] };`;

async function registryWith(files: Record<string, string>, owner: string[], repo: string[]) {
  const root = await temporaryDirectory('tolva-registry-');
  await writeFiles(root, files);
  const config = { owner: { plugins: owner }, repo: { plugins: repo }, issues: [] };
  return loadRegistry({ cwd: root, config } as never);
}

describe('loadRegistry', () => {
  it('loads built-ins first, then owner plugins, then repository plugins', async () => {
    const files = { 'o.js': agentSource('owner', 'gemini'), 'r.js': agentSource('repo', 'aider') };
    const registry = await registryWith(files, ['./o.js'], ['./r.js']);
    const ids = registry.agents.map((runner) => runner.id);
    expect(ids).toEqual(['claude', 'codex', 'gemini', 'aider']);
    expect(registry.reviewers.map((reviewer) => reviewer.id)).toEqual([
      'coderabbit',
      'copilot',
      'greptile',
    ]);
  });

  it('rejects a plugin entry that reuses a built-in id', async () => {
    const files = { 'a.js': agentSource('mine', 'claude') };
    await expect(registryWith(files, [], ['./a.js'])).rejects.toThrow(
      'two agents share the id claude (@tolva/plugin-agents-claude and mine)',
    );
  });
});
