# tolva-plugin-license-header

An example [tolva](../../README.md) plugin. It reports source files without an
`SPDX-License-Identifier` header, and an agent can add them from the rule's brief.

```yaml
# .tolva/config.yml
plugins:
  - ./examples/tolva-plugin-license-header/index.ts
modules:
  license-header:
    files: 'src/**'
```

The plugin is one default export, `definePlugin({ name, modules })`. It uses the helpers of
`@tolva/plugin` (`signalOf`, `outputOf`), which has no dependencies. How to write plugins of every
category is in the [plugin guide](../../docs/guides/plugins.md), with one example per category
under [examples/plugins](../plugins).
