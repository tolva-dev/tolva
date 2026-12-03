# @tolva/cli

The `tolva` command. tolva keeps software repositories moving: deterministic checks find the work,
deterministic tools do what they can, coding agents handle only the rest, and every pull request is
verified and landed through one gate.

```sh
npm install --global @tolva/cli
tolva help
tolva repo:doctor
```

Commands are named `category:command` (`repo`, `purpose`, `feature`, `quality`, `stage`,
`operate`); `tolva <category>` lists a category's commands and `tolva <command> --help` one
command's options. Every command prints JSON with `--json` and only reports its effects with
`--dry-run`.

- [CLI reference](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/cli/README.md)
- [What works today](https://github.com/tolva-dev/tolva/blob/main/docs/support.md)
- [Writing plugins](https://github.com/tolva-dev/tolva/blob/main/docs/guides/plugins.md)

## License

ISC
