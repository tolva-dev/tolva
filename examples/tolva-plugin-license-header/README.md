# tolva-plugin-license-header

An example [tolva](../../README.md) plugin. It reports source files without an
`SPDX-License-Identifier` header, and an agent can add them from the rule's brief.

```yaml
# .tolva/config.yml
plugins:
  - ./examples/tolva-plugin-license-header/index.ts
modules:
  license-header:
    files: src/
```

The plugin is one default export, `{ name, modules }`; see
[Plugins](../../docs/design/interfaces/modules.md#plugins) for the contract. It imports only types from
`@tolva/plugin`, so it runs without depending on tolva at run time.
