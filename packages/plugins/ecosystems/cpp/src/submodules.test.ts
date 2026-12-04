import { recordedTools, tarGzOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { submoduleUpdates } from './submodule-updates.ts';
import { submoduleUrl } from './submodules.ts';

const from = 'a'.repeat(40);
const to = 'b'.repeat(40);
const gitmodules = `[submodule "third_party/fmt"]
\tpath = third_party/fmt
\turl = https://github.com/fmtlib/fmt.git
[submodule "vendor/lib"]
\tpath = vendor/lib
\turl = https://gitlab.com/acme/lib.git
`;
const update = {
  ecosystem: 'gitsubmodule',
  name: 'third_party/fmt',
  from,
  to,
  path: 'third_party/fmt',
};
const archive = (commit: string) => `https://github.com/fmtlib/fmt/archive/${commit}.tar.gz`;
const withModules = (tools: ReturnType<typeof recordedTools>) => ({
  ...tools,
  read: async (path: string) => (path === '.gitmodules' ? gitmodules : undefined),
});

describe('submoduleUpdates.read', () => {
  it('reads a gitlink moved to another commit', () => {
    const file = {
      path: 'third_party/fmt',
      removed: [`Subproject commit ${from}`],
      added: [`Subproject commit ${to}`],
    };
    expect(submoduleUpdates.read(file)).toEqual([update]);
    expect(submoduleUpdates.read({ ...file, added: [] })).toEqual([]);
  });

  it('finds the URL of a submodule path', () => {
    expect(submoduleUrl(gitmodules, 'vendor/lib')).toBe('https://gitlab.com/acme/lib.git');
    expect(submoduleUrl(gitmodules, 'missing')).toBeUndefined();
  });
});

describe('submoduleUpdates.upstream', () => {
  it('diffs the GitHub archives of both commits', async () => {
    const tools = withModules(
      recordedTools({
        [archive(from)]: tarGzOf({ [`fmt-${from}/src/format.cc`]: '// a\n' }),
        [archive(to)]: tarGzOf({ [`fmt-${to}/src/format.cc`]: '// b\n' }),
      }),
    );
    const facts = await submoduleUpdates.upstream(update, tools);
    expect(facts.diff).toContain('-// a\n+// b');
    expect(facts.notes).toEqual(['submodule of fmtlib/fmt']);
  });

  it('compares only submodules on GitHub', async () => {
    const tools = withModules(recordedTools({}));
    const facts = await submoduleUpdates.upstream({ ...update, name: 'vendor/lib' }, tools);
    expect(facts.diff).toBe(
      'only submodules hosted on GitHub are compared (https://gitlab.com/acme/lib.git)',
    );
  });
});
