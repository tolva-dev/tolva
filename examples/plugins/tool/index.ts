// A tool requirement: a module that runs a local analysis tool at an exact version. tolva runs an
// installed `typos` whose version matches, never one from the repository, and caches its output by
// tree; without it the module is skipped and `repo:doctor` names the tool.
import {
  definePlugin,
  outputOf,
  signalOf,
  type Module,
  type Provider,
  tomlTables,
  type IgnoreFile,
  type Rule,
  type ToolRequirement,
} from '@tolva/plugin';

interface Typo {
  path: string;
  line_num: number;
  typo: string;
  corrections: string[];
}

export const typosTool: ToolRequirement = {
  name: 'typos',
  version: '1.29.4',
  releases: { registry: 'github', name: 'crate-ci/typos' },
  launcher: 'binary',
  run: ['--format', 'json', '{root}'],
};

const typos: Provider<Typo[]> = {
  id: 'typos',
  requires: { tools: [typosTool] },
  async run({ tools }) {
    const { exitCode, stdout } = await tools.run(typosTool);
    if (exitCode !== 0 && exitCode !== 2) throw new Error(`typos exited with ${exitCode}`);
    return stdout
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Typo & { type: string })
      .filter((entry) => entry.type === 'typo');
  },
};

const misspelling: Rule = {
  id: 'typos/misspelling',
  summary: 'Misspelled words in code and documentation',
  aspect: 'usability',
  severity: 'low',
  uses: [typos.id],
  detect: (input) =>
    outputOf(input, typos).map((typo) =>
      signalOf(misspelling, 'typos', {
        target: { kind: 'file', id: typo.path },
        location: { path: typo.path, startLine: typo.line_num },
        message: `${typo.typo} should be ${typo.corrections.join(' or ')}`,
        value: { typo: typo.typo, corrections: typo.corrections },
        key: [typo.path, typo.typo],
        fixable: 'none',
      }),
    ),
};

// Words a repository accepts in `_typos.toml` silence findings, so Verify flags new ones.
const typosIgnores: IgnoreFile = {
  tool: 'typos',
  paths: ['_typos.toml', 'typos.toml'],
  entries: (content) =>
    tomlTables(content)
      .filter((table) => table.header.startsWith('default.extend-'))
      .flatMap((table) => [...table.values.keys()].map((word) => `${table.header}: ${word}`)),
};

export const typosModule: Module = {
  id: 'typos',
  summary: 'Spelling, with typos',
  appliesTo: () => true,
  providers: [typos],
  rules: [misspelling],
  ignoreFiles: [typosIgnores],
};

export default definePlugin({ name: 'tolva-plugin-typos', modules: [typosModule] });
