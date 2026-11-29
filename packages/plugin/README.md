# @tolva/plugin

Types and helpers for writing [tolva](https://github.com/tolva-dev/tolva) plugins.

```ts
import {
  definePlugin,
  outputOf,
  signalOf,
  type Module,
  type Provider,
  type Rule,
} from '@tolva/plugin';

const todos: Provider<{ path: string; line: number }[]> = {
  id: 'todos',
  async run({ fs }) {
    const paths = await fs.glob('src/**/*.ts');
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.flatMap((path, i) =>
      (texts[i] ?? '')
        .split('\n')
        .flatMap((text, line) => (text.includes('TODO') ? [{ path, line: line + 1 }] : [])),
    );
  },
};

const todo: Rule = {
  id: 'todos/open',
  summary: 'Open TODO notes',
  aspect: 'maintainability',
  severity: 'low',
  uses: [todos.id],
  detect: (input) =>
    outputOf(input, todos).map(({ path, line }) =>
      signalOf(todo, 'todos', {
        target: { kind: 'file', id: path },
        location: { path, startLine: line },
        message: 'Open TODO',
        key: [path, String(line)],
        fixable: 'none',
      }),
    ),
};

const module: Module = {
  id: 'todos',
  summary: 'TODO notes',
  appliesTo: () => true,
  providers: [todos],
  rules: [todo],
};

export default definePlugin({ name: 'tolva-plugin-todos', modules: [module] });
```

List the plugin under `plugins:` in `.tolva/config.yml`. The contract is described in
[Plugins](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/modules.md#plugins).
