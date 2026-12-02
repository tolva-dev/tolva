<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/brand/lockup-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/brand/lockup-light.svg">
  <img alt="tolva" src="docs/assets/brand/lockup-light.svg" height="48">
</picture>

# tolva

Keeps software repositories moving: deterministic checks find the work, deterministic tools do what
they can, coding agents handle only the rest, and every pull request is verified and landed through
one gate.

Status: in development and not released yet; the design is in [docs/design](docs/design/README.md),
what works and what is left in [docs/support.md](docs/support.md#status), and the roadmap in
[#125](https://github.com/tolva-dev/tolva/issues/125).

## Installation

tolva needs Node.js 24 or later and git. Until the first release, build it from source:

```sh
git clone https://github.com/tolva-dev/tolva && cd tolva
npm install -g pnpm@12 && pnpm install && pnpm build
npm link ./packages/cli   # puts `tolva` on the PATH
```

Pull request gating in CI uses the action in this repository: `tolva init` writes a workflow with
`uses: tolva-dev/tolva@v0`.

## Usage

```sh
tolva init            # write .tolva/, the gate workflow, and a draft purpose and features
tolva check           # measure quality aspects, indicators, and signals
tolva fix             # apply deterministic fixes in the working tree
tolva improve         # open one pull request that fixes the most pressing signals
tolva review <pr>     # review a pull request the gate passed
tolva land <pr>       # merge a verified pull request under the land rules
tolva operate:daemon  # run review, revise, land, and improve across repositories
tolva operate:app     # create the tolva GitHub App so tolva acts as a bot, not as you
```

What tolva checks, for which ecosystems and tools, is in [docs/support.md](docs/support.md). tolva acts
on GitHub as your token or as a GitHub App; [the app guide](docs/guides/github-app.md) sets the app up.
Everything concrete in tolva is a plugin, and [the plugin guide](docs/guides/plugins.md) shows how to
write one for each category.

Every command has `--json` for the envelope other tools read, and `--dry-run` where it writes.
Running `tolva` without a command lists them all.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[ISC](LICENSE)
