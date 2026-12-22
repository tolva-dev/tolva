# @tolva/ci

The `tolva-ci` command: only the commands a CI job runs — `quality:measure`, `quality:check`,
`stage:verify --ci`, `quality:record`, and `quality:sbom` — without the daemon, the web UI, or the
stages that edit code (Build, Improve, Revise, Land). `@tolva/cli` runs the same commands from this
package, so `tolva quality:measure` and `tolva-ci quality:measure` behave the same.

```sh
npx --yes @tolva/ci quality:measure --ci --rev "$SHA" --out tolva-measure
npx --yes @tolva/ci stage:verify --ci --bundle tolva-measure
npx --yes @tolva/ci quality:record --bundle tolva-measure
```

- [CI contract](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/ci-contract.md)
- [CLI reference](https://github.com/tolva-dev/tolva/blob/main/docs/design/interfaces/cli/README.md)

## License

ISC
