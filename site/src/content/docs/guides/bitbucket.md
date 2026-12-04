---
title: Bitbucket
description: Run tolva on a Bitbucket Cloud repository with a token, and read CI artifacts from Bitbucket Pipelines.
sidebar:
  label: Bitbucket
---

tolva works on Bitbucket Cloud repositories much as it works on GitHub: pull requests, comments,
commit statuses as gates, and approvals as reviews. The `bitbucket` forge and the
`bitbucket-pipelines` CI provider are built in. Bitbucket Data Center (self-hosted) is not
supported.

## Which remotes it recognizes

The `origin` remote picks the forge. Bitbucket is chosen for `workspace/repo` remotes on
`bitbucket.org`, over SSH (`git@bitbucket.org:team/app.git`) or HTTPS
(`https://bitbucket.org/team/app.git`).

## Token

tolva acts as one token. It reads the first of:

| Source                                       | Example                                      |
| -------------------------------------------- | -------------------------------------------- |
| `BITBUCKET_TOKEN`                            | `export BITBUCKET_TOKEN=...`                 |
| `forges.bitbucket.token` in the owner config | `token: ...`                                 |
| The file at `forges.bitbucket.tokenPath`     | `tokenPath: ~/.config/tolva/bitbucket-token` |

Two kinds of token work:

- **An access token** (repository, project, or workspace). tolva sends it as a Bearer token. It acts
  as the token's own bot user, so what tolva opens is not yours and you can approve it.
- **An Atlassian API token or an app password**, which acts as you. Set the account it belongs to
  in `BITBUCKET_USERNAME` or `forges.bitbucket.username`: your Atlassian email address for an API
  token, or your Bitbucket username for an app password. tolva sends the pair as Basic auth.

The token needs to read and write the repository, pull requests, and issues, and to write
pipelines statuses. tolva pushes its branches over HTTPS with the same token, so the pushes and the
API writes show the same user. Answers to [decisions](../concepts/decisions.md) are posted with the
same token too, so use an API token if your answers should count as yours.

```yaml
# ~/.config/tolva/config.yml
forges:
  bitbucket:
    tokenPath: ~/.config/tolva/bitbucket-token
    username: me@example.com # only for an API token or app password
```

`repo:doctor` shows which token tolva resolved.

## Labels

Bitbucket has no labels, and tolva relies on them (`tolva:hold`, `tolva:idea`, the decision
labels). tolva keeps them in a line at the end of a pull request's description or an issue's
content, which Bitbucket does not render:

```markdown
[//]: # 'tolva-labels: tolva:idea, tolva:hold'
```

To label something yourself, such as putting `tolva:hold` on an issue to stop tolva, edit the
description and add that line, or add a label to an existing one, comma-separated.

## Issues

tolva files ideas, decisions, and its ledger as issues in the repository's issue tracker. Turn it
on in **Repository settings > Issue tracker**. Without it, tolva finds no issues and cannot open
any. Issues in `new`, `open`, `submitted`, and `on hold` count as open; tolva closes an issue by
resolving it.

## Bitbucket Pipelines

When the repository has a `bitbucket-pipelines.yml`, tolva reads
[CI contract](../concepts/signals-and-indicators.md) artifacts from Bitbucket Pipelines.
Pipelines keeps a step's artifacts only for the steps after it and offers no API to read them, so
the step that writes the reports uploads them to the repository's **Downloads** as one archive
per commit, `tolva-<commit>.zip`. tolva downloads it with its token. In the step:

```yaml
- step:
    name: Test
    script:
      - npm test -- --coverage
    after-script:
      - mkdir -p tolva-coverage && cp coverage/lcov.info tolva-coverage/ || true
      - zip -r "tolva-$BITBUCKET_COMMIT.zip" tolva-coverage
      - curl -sf -H "Authorization: Bearer $BITBUCKET_TOKEN" -F files=@"tolva-$BITBUCKET_COMMIT.zip" https://api.bitbucket.org/2.0/repositories/$BITBUCKET_REPO_FULL_NAME/downloads
```

The image needs `zip` and `curl`. Give the repository a secured `BITBUCKET_TOKEN` variable holding
a token that may write; with an API token, upload with `-u "$BITBUCKET_USERNAME:$BITBUCKET_TOKEN"`
instead of the Bearer header. Downloads count against the repository's storage, so remove old
archives from time to time.

`stage:verify --ci` in a pull request pipeline finds the pull request from `BITBUCKET_PR_ID`, and
posts statuses with the same `BITBUCKET_TOKEN`.

## Differences from GitHub

- **Numbers**: Bitbucket numbers issues and pull requests separately. Where tolva addresses either
  by number, it means the kind it last read under that number, else the pull request with it, else
  the issue.
- **Gates**: each Pipelines run and each external status is a gate. A stopped run fails its gate.
  There are no check runs, so tolva posts `tolva/verify` and `tolva/review` as build statuses.
- **Merging**: Bitbucket's merge API takes no expected head. tolva checks the head right before it
  merges and refuses when it moved, but a push in the moment between that check and the merge is
  merged too. tolva merges with the repository's default merge strategy.
- **Mergeability**: Bitbucket reports conflicts but not merge checks, so tolva sees an open pull
  request as conflicting or clean. A merge that a merge check blocks fails when tolva tries it.
- **Updating branches**: Bitbucket has no API to update a pull request's branch, so tolva never
  updates one; Bitbucket does not require an up-to-date branch to merge.
- **Reviews**: tolva's review is a comment, plus one inline comment for each line comment.
  Approvals and change requests count as submitted reviews.
- **Releases**: Bitbucket has no releases. tolva tags the commit with the notes as the tag's
  message.
- **Write access**: tolva can tell who may write to the repository when its token has workspace
  admin; otherwise it knows only whether the token's own user may, and treats others as unable to.
- **Not built yet**: `tolva init` writes no `bitbucket-pipelines.yml` step, the daemon clones only
  from GitHub, and no rules check `bitbucket-pipelines.yml` itself.
