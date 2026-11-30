// A check module: a provider reads files once per commit, a pure rule turns its output into
// signals, and a deterministic fix repairs each signal.
import {
  definePlugin,
  outputOf,
  signalOf,
  type Module,
  type Provider,
  type Rule,
} from '@tolva/plugin';

interface TextFile {
  path: string;
  endsWithNewline: boolean;
}

const files: Provider<TextFile[]> = {
  id: 'final-newline-files',
  async run({ fs }) {
    const paths = await fs.glob('**/*.{md,ts,js,json,yml,yaml}');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({
      path,
      endsWithNewline: (texts[index] ?? '\n').endsWith('\n'),
    }));
  },
};

const missing: Rule = {
  id: 'final-newline/missing',
  summary: 'Text files that do not end with a newline',
  aspect: 'maintainability',
  severity: 'low',
  uses: [files.id],
  detect: (input) =>
    outputOf(input, files)
      .filter((file) => !file.endsWithNewline)
      .map((file) =>
        signalOf(missing, 'final-newline', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path },
          message: 'No newline at the end of the file',
          key: [file.path],
          fixable: 'deterministic',
        }),
      ),
  fix: async (signal, { fs }) => {
    const path = signal.location?.path;
    const text = path === undefined ? undefined : await fs.read(path);
    return path === undefined || text === undefined ? [] : [{ path, content: `${text}\n` }];
  },
};

export const finalNewline: Module = {
  id: 'final-newline',
  summary: 'Text files end with a newline',
  appliesTo: () => true,
  providers: [files],
  rules: [missing],
};

export default definePlugin({ name: 'tolva-plugin-final-newline', modules: [finalNewline] });
