---
title: GitLab
description: Run tolva on a gitlab.com or self-managed GitLab project with an access token, and read CI artifacts from GitLab CI.
sidebar:
  label: GitLab
---

tolva works on GitLab projects the way it works on GitHub repositories: merge requests are pull
requests, notes are comments, commit statuses are gates, and approvals are reviews. The `gitlab`
forge and the `gitlab-ci` CI provider are built in.

## Which remotes it recognizes

The `origin` remote picks the forge. GitLab is chosen for remotes on:

- `gitlab.com`;
- any host whose first label is `gitlab`, such as `gitlab.example.com`;
- the hosts in `GITLAB_HOST`, comma-separated, such as `GITLAB_HOST=code.example.com`.

SSH and HTTP(S) remotes both work, and so do nested groups (`group/subgroup/project`). tolva talks
to the instance the remote points at, under `/api/v4`.

## Access token

tolva acts as one access token: a personal, group, or project access token. It reads the first of:

| Source                                    | Example                                   |
| ----------------------------------------- | ----------------------------------------- |
| `GITLAB_TOKEN`                            | `export GITLAB_TOKEN=glpat-...`           |
| `forges.gitlab.token` in the owner config | `token: glpat-...`                        |
| The file at `forges.gitlab.tokenPath`     | `tokenPath: ~/.config/tolva/gitlab-token` |

The token needs the `api` scope, and its user needs the Developer role to open merge requests,
post statuses, and push, or Maintainer to merge into protected branches. A project access token
acts as the project's bot user, so what tolva opens is not yours and you can approve it. tolva
pushes its branches over HTTPS with the same token, so the pushes and the API writes show the same
user.

`tolva decide` posts your answers to [decisions](../concepts/decisions.md), and answers count only
when they are not written as tolva. When tolva acts as a project or group bot, give it your own
personal access token (`api` scope) for answers: `GITLAB_ANSWER_TOKEN`, `forges.gitlab.answerToken`,
or the file at `forges.gitlab.answerTokenPath`. Without one, answers are posted with the token tolva
acts with, which works when that token is yours.

```yaml
# ~/.config/tolva/config.yml
forges:
  gitlab:
    tokenPath: ~/.config/tolva/gitlab-token
    answerTokenPath: ~/.config/tolva/gitlab-answer-token # your own token, for answers
    url: https://gitlab.example.com:8443 # only when the API is not where the remote points
```

`url` applies to projects whose remote has the same host name; use it when the instance's web and
API address differs from the remote's in port or scheme. `repo:doctor` shows which token tolva
resolved.

## Webhooks

The daemon polls GitLab every 60 seconds between sweeps. When GitLab can reach the daemon, project
webhooks tell it at once instead. Configure a secret token and start the daemon with `--webhook`:

```yaml
# ~/.config/tolva/config.yml
forges:
  gitlab:
    webhookSecretPath: ~/.config/tolva/gitlab-webhook-secret # or GITLAB_WEBHOOK_SECRET
```

```sh
tolva operate:daemon --webhook 8787            # 127.0.0.1:8787, behind a TLS proxy or tunnel
tolva operate:daemon --webhook 0.0.0.0:8787    # every interface
```

In the project's **Settings > Webhooks**, add the public HTTPS URL that reaches that port, the same
secret token, and the triggers **Push events**, **Comments**, **Merge request events**, and
**Pipeline events**. A delivery without the secret is refused (401) before its body is read. A
delivery for a project the daemon does not track is accepted and ignored. Polling and the periodic
sweep go on, so a lost delivery only waits for them; with webhooks you can poll less often
(`--poll 300`) or not at all (`--poll 0`).

## GitLab CI

When the repository has a `.gitlab-ci.yml`, tolva reads [CI contract](../concepts/signals-and-indicators.md)
artifacts from GitLab CI: the files a job keeps under an artifact's name, such as
`tolva-coverage/lcov.info`, from the newest finished pipeline of the commit. tolva reads them
through the GitLab API with its token. In the job that writes the reports:

```yaml
test:
  script:
    - npm test -- --coverage
  after_script:
    - mkdir -p tolva-coverage && cp coverage/lcov.info tolva-coverage/
  artifacts:
    when: always
    paths:
      - tolva-coverage/
```

`stage:verify --ci` in a merge request pipeline finds the merge request from
`CI_MERGE_REQUEST_IID`. It posts statuses with the token, so give the job a masked
`GITLAB_TOKEN` variable; the job token (`CI_JOB_TOKEN`) cannot post them.

`tolva init` writes these jobs for you in `.gitlab/ci/tolva.yml`, for `.gitlab-ci.yml` to include.
They run `@tolva/cli` at the version npm listed as latest when init ran. `quality:record` pushes
`tolva/history` with `-o ci.skip`, so recording starts no branch pipeline.

## Differences from GitHub

- **Numbers**: GitLab numbers issues and merge requests separately (`#3` and `!3`). tolva says
  which one it means. Only `tolva decide <number>` leaves it to GitLab: the kind tolva last read
  under that number, else the merge request with it, else the issue.
- **Gates**: each CI job and each external status is a gate. The pipeline's own status is not,
  because GitLab folds tolva's statuses into it. A failed job that is allowed to fail is neutral,
  and a manual job is skipped. There are no check runs, so tolva posts `tolva/verify` and
  `tolva/review` as commit statuses.
- **Merging and updating**: tolva merges at the head it verified (GitLab refuses when the head
  moved) and updates a merge request by rebasing it.
- **Reviews**: tolva's review is a note, plus one diff discussion for each line comment. Approvals
  count as submitted reviews.
- **Cloning**: list a GitLab repository in the owner config's `repositories` by its remote URL
  (`git@gitlab.com:group/project.git`). The daemon clones it from there.
