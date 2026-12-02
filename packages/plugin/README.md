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
[Plugins](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/modules.md#plugins),
and the [plugin guide](https://github.com/tolva-dev/tolva/blob/main/docs/guides/plugins.md) walks
through every category.

## Host types

The types a plugin implements or returns are exported here too, types only: the `Forge` interface
and its values (`ForgeView`, `Credential`, `Identity`, `RepoRef`, `PullRequestDetails`, `Gate`, …)
for forge plugins, `Agent`, `AgentPrompt`, and `AgentResult` for agent runners, `ReviewOutcome` and
`ModelFinding` for external reviewers, and `Topic` and the `Asker` types for decision topics. `ForgeProvider`,
`AgentRunner`, and `ExternalReviewer` default their type parameters to them. `WorkType`, `TaskKind`, `Recipe`,
and the step types (`StepContext`, `StepResult`, `Evidence`, …) are the types of work types and the
recipes that do them, and `ReleaseRegistry` the type of a registry tools publish new versions to.

## Testing

`@tolva/plugin/testing` has test doubles for a plugin's own tests:

```ts
import { signalsOf } from '@tolva/plugin/testing';

const signals = await signalsOf(module, { 'src/a.ts': '// TODO\n' }, { config: {} });
```

`signalsOf` runs a module's providers and rules over in-memory files, `memoryFs` is a `FileSystem`
of them, `toolsOf` and `reportsOf` stand in for tool runs and parsed CI reports, `recordedTools`
answers upstream fetches from recorded responses, and `zipOf`, `tarOf`, and `tarGzOf` build
archives.

## Agent contract

The package also carries the
[agent contract](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/agent-contract.md)
tolva uses for every model call, so another runner can implement it without depending on tolva: the
`AgentTask`, `AgentReport`, and the result type of each task kind, `agentKinds` with each task
kind's mode and allowed intents, and `agentSchemas`, the JSON Schemas of the task, of the fields the
model writes (`reply`), and of the whole report (`report`) for each task kind.
