# The tolva GitHub App

tolva acts on GitHub either as a person's token or as a GitHub App. This guide explains the choice,
creates the app with `tolva operate:app`, and installs it on repositories.

## App or user token

|                       | User token                                            | GitHub App                                                     |
| --------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| Configured by         | `GH_TOKEN`, then `GITHUB_TOKEN`, then `gh auth token` | `forges.github.app` in the owner config, or `TOLVA_APP_*`      |
| Pull requests, merges | Show as the token's user                              | Show as `<slug>[bot]`                                          |
| Commits               | Authored by `tolva`                                   | Authored by `<slug>[bot]`                                      |
| Reach                 | Everything the user can reach                         | Only the repositories the app is installed on                  |
| Permissions           | The token's scopes                                    | Exactly the list below                                         |
| Rate limit            | The user's                                            | Its own, per installation                                      |
| Pull request reviews  | The user's pull requests cannot be approved by them   | Pull requests by the bot can be approved by the owner as usual |

A user token is the quickest start and needs nothing below. Use an app when tolva should not act as
you: your own pull requests stay yours, the owner can review what tolva opens, and a leaked key
reaches only the repositories the app is installed on. Answers to [decisions](../design/interfaces/decisions.md)
(`tolva decide`) are always posted with your own token, never as the app.

## Create the app

```sh
tolva operate:app                 # an app owned by you
tolva operate:app --org acme      # an app owned by the acme organization
tolva operate:app --dry-run       # print the manifest and write nothing
```

`operate:app` serves a page on `127.0.0.1` and prints its address. Opening it posts tolva's app
manifest to GitHub's new-app page; GitHub asks you to confirm the name (default `tolva-<owner>`, set
another with `--name`; app names are unique across GitHub, so change it there if it is taken) and
sends the browser back with a code. tolva exchanges the code for the app's id and private key,
writes the key next to the owner config as `<slug>.private-key.pem`, readable only by you, and sets:

```yaml
# ~/.config/tolva/config.yml
forges:
  github:
    app:
      id: 123456
      privateKeyPath: ~/.config/tolva/tolva-acme.private-key.pem
```

Older configs put this under a top-level `github:` section. tolva still reads it, but it is
deprecated: `repo:doctor` warns about it, and running `operate:app` again moves it.

It never prints the key. If the browser cannot reach the local page, finish the same flow elsewhere
and pass the code from the address GitHub sent you to: `tolva operate:app --code <code>`. The code
expires after an hour. `TOLVA_APP_ID` and `TOLVA_APP_PRIVATE_KEY_PATH` override the owner config,
for a daemon that reads its secrets from the environment.

## Permissions

The app asks for what tolva's writes need and nothing else. It subscribes to no webhook events:
tolva polls.

| Permission      | Access | Why                                                                                     |
| --------------- | ------ | --------------------------------------------------------------------------------------- |
| Contents        | write  | Push branches for setup, fixes, and revisions; merge pull requests; the history branch  |
| Pull requests   | write  | Open, update, and comment on pull requests; read reviews and mergeability               |
| Issues          | write  | Ledger, report, and decision issues; labels, including `tolva:hold`                     |
| Commit statuses | write  | Post `tolva/verify` and `tolva/review` when acting as a user token                      |
| Checks          | write  | Post `tolva/verify` and `tolva/review` as check runs; read the check runs gating a head |
| Workflows       | write  | Push changes under `.github/workflows/`, such as the gate workflow `init` writes        |
| Actions         | read   | Download the CI contract artifacts from workflow runs                                   |
| Metadata        | read   | Required by GitHub for every app                                                        |

Changing the list later means editing the app's permissions on GitHub, after which every installation
has to accept them. An app created before check runs asked for `checks: read`: until it is granted
`checks: write`, `repo:doctor` names the missing permission and tolva keeps posting commit statuses.

As the app, `tolva/verify` and `tolva/review` are check runs: the report is the run's summary and
every finding on a line is an annotation on the pull request's files (up to 50). With a user token
they are commit statuses with a one-line description. Land rules and branch protection read either,
so a required `tolva/verify` keeps working when the identity changes.

## Install it

The app acts only where it is installed. `operate:app` prints the installation page,
`https://github.com/apps/<slug>/installations/new`; choose the account and either all repositories
or the ones tolva manages. One app serves every repository it is installed on, so an organization
needs one app, installed once, and a person who keeps repositories under several organizations can
make the app public on its settings page and install the same app in each of them.

For each repository tolva resolves the identity anew: when the app is installed there it mints an
installation token and acts as the app; when the app is configured but not installed there, it falls
back to the user token.

## In the gate workflow

`tolva init` checks which identity it will act as and says so in its pull request:

- **App installed**: the gate workflow gets a step that mints an app token with
  `actions/create-github-app-token`, and the tolva step posts with it, so `tolva/verify` and the
  report come from the app too. Add two repository (or organization) secrets before merging:
  `TOLVA_APP_ID` with the app id, and `TOLVA_APP_PRIVATE_KEY` with the contents of the key file.
- **App configured, not installed**: `init` warns and links the installation page; the workflow
  posts with the job's `GITHUB_TOKEN`. After installing, add the step below by hand.
- **User token**: nothing identity-specific is written; the workflow posts with `GITHUB_TOKEN`.

```yaml
- name: Token of the tolva GitHub App
  id: app-token
  uses: actions/create-github-app-token@<sha> # pin it
  with:
    app-id: ${{ secrets.TOLVA_APP_ID }}
    private-key: ${{ secrets.TOLVA_APP_PRIVATE_KEY }}
- uses: tolva-dev/tolva@v0
  with:
    token: ${{ steps.app-token.outputs.token }}
```

## Check it

`tolva repo:doctor` in a repository reports the `identity` check:

| Result                                                    | Status  | Fix                                                        |
| --------------------------------------------------------- | ------- | ---------------------------------------------------------- |
| `GitHub App <slug> (installation <id>) on <owner>/<name>` | ok      |                                                            |
| The app lacks permissions tolva needs, listed by name     | problem | Grant them in the app settings, accept on the installation |
| `GitHub App <slug> is not installed on <owner>/<name>`    | problem | Install the app on the repository                          |
| `user token from GH_TOKEN` (or the other sources)         | ok      |                                                            |
| No credentials at all                                     | warning | Set `GH_TOKEN`, `gh auth login`, or configure the app      |
| The key cannot be read, or GitHub rejects the app         | problem | Check `forges.github.app` in the owner config              |

`result.identity` in `repo:doctor --json` carries the identity, never the key or a token.

## Rotate the key

On the app's settings page on GitHub, generate a new private key, save it over the file named by
`privateKeyPath` (keep it readable only by you), and delete the old key there. tolva reads the key
on start, so restart the daemon. Update the `TOLVA_APP_PRIVATE_KEY` secret of repositories that mint
app tokens in their workflow.
