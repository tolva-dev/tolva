# Providers

Everything concrete tolva talks to sits behind a contract: forges, CI services, coding agents,
external reviewers, update bots, ecosystems, report formats, notifiers, and the checks themselves
([modules](modules.md)). Adding GitLab, a CI service, a reviewer, an update bot, or a language is one
registered implementation, from tolva or from a plugin, and no stage changes.

## Registries

One registry per category. Each entry has an `id`, unique within its category, and implements a
small contract; stages look entries up by what they need (the forge that matches `origin`, the
ecosystems whose markers are present) and never by vendor name.

### ForgeProvider

```ts
interface ForgeProvider {
  id: string; // 'github'
  matches(remote: string): RepoRef | undefined; // parses the origin URL
  credential?(repo: RepoRef, sources: CredentialSources): Promise<Credential>;
  personCredential?(repo: RepoRef, sources: CredentialSources): Promise<Credential>; // never an app
  open(repo: RepoRef, credential: Credential): Forge; // the Forge, normalized below
  site?(repo: RepoRef): ForgeSite; // its web templates from the remote alone, no credential
  cloneUrl?(slug: string): string; // where the daemon clones a bare `owner/name` from
  appSetup?: AppSetup; // operate:app: registering tolva's app, for forges with apps
  credentialEnvPrefixes?: string[]; // 'GH_', 'GITHUB_': variables no agent environment carries
  webhook?: WebhookIntake; // operate:daemon --webhook: deliveries as change triggers
}

interface WebhookIntake {
  accepts(request: WebhookRequest): boolean; // a header only this forge sends
  secret(sources: CredentialSources): Promise<string | undefined>; // the configured secret
  verify(request: WebhookRequest, secret: string): boolean; // in constant time (`sameSecret`)
  read(request: WebhookRequest): { repo: RepoRef; triggers: ChangeTrigger[] } | undefined;
}

interface AppSetup {
  manifest(request: AppRequest): unknown; // the forge's app manifest
  form(request: AppRequest, state: string): { action: string; fields: Record<string, string> };
  convert(code: string): Promise<{ id: string; slug: string; privateKey: string }>;
  installUrl(slug: string): string; // where the owner installs the app
  settings(app: { id: string; privateKeyPath: string }): Record<string, unknown>; // owner config section
}

interface CredentialSources {
  env: Record<string, string | undefined>;
  home: string;
  settings: unknown; // the owner config's `forges.<id>`, or the deprecated top-level `<id>:`
  readFile(path: string): Promise<string>;
  run(command: string, args: string[]): Promise<string>;
}

type Mergeability = 'clean' | 'behind' | 'conflict' | 'blocked' | 'unknown';
type GateState = 'pending' | 'success' | 'failure' | 'neutral' | 'skipped';
type Gate = {
  name: string;
  conclusion: GateState;
  title?: string;
  description?: string;
  url?: string;
};

interface PushTarget {
  url: string; // the repository, with no credential in it
  username: string;
  password: string; // the token of the resolved identity; only the writer's push reads it
  skipCiOptions?: string[]; // `git push -o` options that keep a push from starting CI
}

interface ForgeSite {
  name: string; // 'GitHub', for messages
  web: RepoWeb; // URL templates, filled by the caller
  limits: { commentChars: number };
}

interface RepoWeb {
  blob: string; // 'https://github.com/o/r/blob/{ref}/{path}'
  commit: string; // 'https://github.com/o/r/commit/{sha}'
  line: string; // '#L{start}'
  lines: string; // '#L{start}-L{end}'
  pull?: string; // 'https://github.com/o/r/pull/{number}', which release notes link to
  issue?: string; // 'https://github.com/o/r/issues/{number}'
  run?: string; // 'https://github.com/o/r/actions/runs/{id}', a CI run
}
```

`@tolva/plugin` defines the `Forge` interface and its normalized types, types only, so a forge
plugin outside the repository implements the whole interface; `@tolva/forge` re-exports them with
the runtime around them (`readOnly`, `slugOf`, `gateNote`, the credential errors, and the
vendor-neutral pieces forge plugins share: `tokenOf`, `observingFetch`, `conditionalReads`, and the
change-feed helpers `baseChanges`, `commentTriggers`, and `parseCursor`). Neither names a
vendor.
`PullRequestDetails` carries `mergeability`; `checks(sha)` returns gates, one concept for what GitHub
splits into commit statuses and check runs; `setStatus` takes a `GateState`. The optional
`setCheckRun(run)` creates or updates the check run with a name on a head (conclusion, title,
summary, annotations) and is present only when the credential's `checkRuns` says the identity may
post them; without it the writer posts a commit status. Readers treat a status's `description` and a
check run's `title` alike (`gateNote`), so Land, the merge train, and the review and revise
snapshots read `tolva/verify` and `tolva/review` from either. The optional
`closePullRequest(number)` closes a pull request unmerged, as Land does with tolva's own change
Verify rejected: GitHub sets its state to `closed`, GitLab sends the merge request `state_event:
close`, and Bitbucket declines the pull request; without it the `pull-close` write fails. A `Credential` carries
the normalized `Identity`, a token function, a description, and any problem the owner should fix;
`repo:doctor` prints those, and a `MissingCredentialError` says what stops working without one.
A `Forge` extends `ForgeSite`: the verify and review reports link blobs and commits through its
`web` templates and fit their comments into `limits.commentChars`, naming the forge when sections are
left out. The templates are plain data, so the verify result carries them as `forge`.
The optional `ForgeProvider.site(repo)` returns the same `ForgeSite` from the matched remote alone,
with no credential and no call, so the web UI links pull requests (merge requests on GitLab),
issues, commits, and files to the forge. GitHub, GitLab, and Bitbucket provide it.
The optional `ensureLabels(labels)` creates the labels a repository does not have yet, with their
color and description, and leaves the ones it has; GitHub creates each and ignores `422` (already
exists). `PullRequestDetails.state` is `open`, `closed`, or `merged` (open when absent).
The optional `createRelease(release)` tags `sha` with `tag` and publishes the forge release with a
title and notes in one call, returning its URL; a tag that already has a release is left as it is.
It is a write method, behind the writer's `release` write ([release](../stages/release.md#release)).
`ClosedPullRequest.title` is what the release notes list for a merged pull request.
`Forge.pushTarget()` returns a `PushTarget` for the credential the forge was opened with, so a push
is made as the same identity as the API writes; it is a write method, which only the
[writer](../structure/writes.md#identity) holds. Its `skipCiOptions` are the push options that keep
a push from starting CI, which the writer passes only for a push that asks (`skipCi`, as
`quality:record`'s push of `tolva/history` does); a forge without them starts CI as it would.
The optional `webhook` (`WebhookIntake`) takes the forge's webhook deliveries as an alternative to
polling: `accepts` claims a delivery by a header only the forge sends, `secret` reads the secret
the owner configured, `verify` compares the delivery's against it in constant time (`sameSecret`
from `@tolva/forge`, which compares SHA-256 digests so neither length leaks), and `read` names the
repository and the same `ChangeTrigger`s `changes` would, or nothing for an event tolva does not act
on. The daemon checks the secret before it reads the body ([triggers](../structure/scheduler.md#triggers)).
The optional `changes(cursor)` (`ChangeFeed`) is the capability behind the daemon's
[event triggers](../structure/scheduler.md#triggers): given the opaque cursor it returned last time,
it names what changed since as `ChangeTrigger`s (a pull request updated or given a new head, gates
finished on a head, a comment written, the default branch moved) and returns the next cursor. The
first call, without a cursor, only takes a baseline. GitHub implements it with conditional requests
(ETags, so an unchanged read costs no rate limit) on the open pull list sorted by `updated_at`, the
combined status and check suites of each non-draft head, the comments since the last look, and the
default branch. A forge without it leaves the daemon to its periodic sweep.
Every GET the GitHub and GitLab forges make outside the feed goes through `cachingFetch` from
`@tolva/forge`: an answer with an ETag is kept per credential, accept header, and URL (the
process-wide `sharedEtags`, 1000 answers, none over 1 MB or not JSON), the same read is asked again
with `If-None-Match`, and a 304 is served from the kept body, so repeated reads within a command and
across the daemon's passes cost no rate limit. `retryingFetch` waits out a throttle once (429, or
403 with `Retry-After` or an exhausted limit) when the wait is at most a minute, else fails as
before. GitHub's REST client follows `Link: rel="next"` for a full-page (`per_page=100`) list, up to
ten pages and only on the API's own host.
The optional `quota()` returns the `ForgeQuota` the forge's last answer reported for its credential:
`limit`, `remaining`, `resetAt`, when it was observed, and an opaque `key` naming the credential, so
every forge opened with the same credential in one process shares it. It reads nothing itself; the
daemon's [admission](../structure/scheduler.md#forge-quota) keeps a reserve of it. GitHub reads the
`x-ratelimit-*` headers of every REST answer and the `rateLimit` of its GraphQL query, keyed by the
app installation or the user token's source, and reports the resource with the least of its limit
left.
`personCredential` is the person's own credential for posting [answers](decisions.md#channels): it
never resolves an app identity, and `stage:decide` refuses when the forge has none to offer.
`originForge` opens the first forge whose `matches` accepts `origin`; the daemon clones a
`repositories` entry that is a remote URL as written once a registered forge `matches` it (refusing a
URL that carries a password), keyed by the URL's path, and a bare `owner/name` from the first forge
with `cloneUrl`; Land's `nextStep` and revise's `decide` branch on `Mergeability` alone.
The methods a pull request and an issue share (`issue`, `comment`, `comments`, `issueComments`,
`upsertComment`, `addLabels`, `removeLabel`) take an optional `ThreadKind`, `pull` or `issue`, where
the caller knows which it means: the writer passes its write's subject kind, and the readers of
verdict, review, and revise threads pass `pull`, those of ideas, plans, and decision issues `issue`.
A forge that numbers the two apart reads it; GitHub, which shares the numbers, ignores it.

Example: `github` (`packages/plugins/forge/github/`) maps `clean`, `unstable`, and `has_hooks` to
`clean`, `dirty` to `conflict`, `behind` as it is, a `null` mergeable to `unknown`, and any other
state to `blocked`; folds an `error` status into `failure`, and posts `neutral` and `skipped` as
`success`; posts check runs only as an App installation granted `checks: write` (a pending run is
`in_progress`; annotation levels are `failure`, `warning`, and `notice` by severity), updating the
App's own latest run by name unless it already carries annotations; reads the App from `forges.github.app` or `TOLVA_APP_*`, falling back to `GH_TOKEN`,
`GITHUB_TOKEN`, or `gh auth token` (the person credential reads only these), and reports an
installation that lacks one of the app's permissions; registers the app through GitHub's manifest
flow (`appSetup`, the only place the permission list lives); offers its REST API to CI plugins as
`api` (GETs under `/repos/<owner>/<name>`, with the resolved token); pushes to `https://github.com/<owner>/<name>.git` as `x-access-token` with the
installation or user token; links into `https://github.com/<owner>/<name>` and caps comments at 65,536
characters; and is the only place
`mergeable_state` appears.

Example: `gitlab` (`packages/plugins/forge/gitlab/`) implements the contract over GitLab's REST API
v4 for gitlab.com and self-managed instances. It recognizes remotes on `gitlab.com`, on any host
whose first label is `gitlab` (`gitlab.example.com`), and on the hosts `GITLAB_HOST` names
(comma-separated), over SSH or HTTP(S) and in nested groups: the last path segment is `name` and the
groups before it are `owner`, and the project is addressed by its URL-encoded full path. It talks to
the instance the remote points at, or to `forges.gitlab.url` when that names the same host (another
port or scheme). Its credential is an access token (personal, group, or project) from
`GITLAB_TOKEN`, then `forges.gitlab.token`, then the file at `forges.gitlab.tokenPath`, always a
`user` identity. The person credential is the owner's personal access token from
`GITLAB_ANSWER_TOKEN`, then `forges.gitlab.answerToken`, then the file at
`forges.gitlab.answerTokenPath`, so tolva can act as a project or group bot while answers count as
the owner's; without one it is the same token. Merge requests are pull requests,
notes are comments, and approvals are the submitted reviews (naming no commit); `createReview` posts
one diff discussion per line comment on the latest diff version and a note with the body, listing
the comments GitLab could not place on a diff line. `detailed_merge_status` maps `mergeable` to
`clean`, `need_rebase` to `behind`, `conflict` and `broken_status` to `conflict`, the states still
being computed to `unknown`, and every other state to `blocked`. `checks(sha)` reads the commit
statuses, which are every job of the head's pipelines and every external status; the pipeline's own
status is not a gate, because GitLab folds external statuses (tolva's among them) into it. A job
allowed to fail that failed is `neutral`, a manual or skipped job `skipped`; `setStatus` posts
`pending`, `failed`, or `success` and ignores GitLab's refusal to move a status to the state it is
in. `merge` passes `sha`, so GitLab refuses (409) when the head moved; `updateBranch` checks the head
and then rebases. GitLab numbers issues and merge requests separately: the methods for pull requests
address merge requests, the ones for issues address issues, and the shared ones address the
`ThreadKind` the caller names, else the kind the forge last read or wrote under that number, else
the merge request with it, else the issue. `changes` reads the open merge
requests by `updated_at`, the statuses of each non-draft head, the project's `commented` events,
and the default branch with `If-None-Match`; `quota` reads the `RateLimit-*` headers of every
answer, keyed by the host and the token's source; `api` offers GETs under the project to CI plugins;
pushes go to `<instance>/<path>.git` as `oauth2` with the token, and `ci.skip` keeps a push from
starting a pipeline (`skipCiOptions`); `webhook` takes project hooks whose `X-Gitlab-Token` is the
secret from `GITLAB_WEBHOOK_SECRET`, `forges.gitlab.webhookSecret`, or the file at
`forges.gitlab.webhookSecretPath`, reading merge request events as `pull-updated` (a new head on
`open`, `reopen`, or an update with `oldrev`), notes on merge requests and issues as `comment`,
finished merge request pipelines as `checks-completed`, and pushes to the default branch as
`base-moved`; links use `/-/blob`, `/-/commit`,
and `/-/merge_requests`; comments are capped at 1,000,000 characters. It posts no check runs and
has no `cloneUrl` or app setup: the daemon clones a GitLab repository from its remote URL in
`repositories`.

Example: `bitbucket` (`packages/plugins/forge/bitbucket/`) implements the contract over Bitbucket
Cloud's REST API 2.0. It recognizes `workspace/repo` remotes on `bitbucket.org` over SSH or HTTPS;
Bitbucket Data Center is not covered. Its credential is a token from `BITBUCKET_TOKEN`, then
`forges.bitbucket.token`, then the file at `forges.bitbucket.tokenPath`, always a `user` identity:
an access token (repository, project, or workspace) is sent as a Bearer token, and an API token or
app password is sent as Basic auth with the account from `BITBUCKET_USERNAME` or
`forges.bitbucket.username`. The person credential is the same token. Bitbucket has no labels, so
the forge keeps them in a Markdown comment line at the end of a pull request's description or an
issue's content, `[//]: # (tolva-labels: a, b)`, which Bitbucket does not render; bodies are read
without it and written keeping it, and `ensureLabels` is absent. Issues are the repository's issue
tracker, whose open states are `new`, `open`, `submitted`, and `on hold`; closing resolves one, and
reads find no issues where the tracker is disabled. Numbers are kept apart as in `gitlab`: the shared
methods address the `ThreadKind` the caller names, else the kind last read or written under a
number, else the pull request with it, else the issue. Pull requests name commits by twelve characters, which the forge resolves to full
hashes once each. Bitbucket reports no mergeability: an open pull request whose diffstat shows a
`merge conflict` (or a `local deleted` or `remote deleted` file) is `conflict`, every other open
one `clean`; it never reports `behind`, since Bitbucket has no update-branch API, and
`updateBranch` checks the head and then refuses. Bitbucket's merge takes no expected head, so
`merge` reads the head and refuses when it is not `sha`, then merges with the repository's default
strategy; a push between those two calls is merged with it. `checks(sha)` reads the commit
statuses, one per Pipelines run and per external status, named by `name` or else `key`;
`SUCCESSFUL` is `success`, `FAILED` and `STOPPED` are `failure`, `INPROGRESS` is `pending`.
`setStatus` posts a build status keyed by its name (40 characters at most), which replaces the
status with the same key, linking to the commit. Approvals and change requests of the participants
are the submitted reviews (naming no commit); `createReview` posts one inline comment per line
comment and a comment with the body, listing the comments Bitbucket refused. `canWrite` reads the
workspace's repository permissions, which needs workspace admin, else the token's own permission
when the person is the token's user, and is false otherwise.
`createRelease` creates a tag at the commit with the notes as its message, since Bitbucket has no
releases, and `latestRelease` is the newest tag. `changes` reads the open pull requests by
`updated_on`, the statuses of each non-draft head, the repository's pull request activity, the
comments on issues updated since the day before the last look, and the default branch's ref, each
with `If-None-Match` where Bitbucket sent an ETag. `quota` reads `X-RateLimit-Limit` with
`X-RateLimit-Remaining` and `X-RateLimit-Reset` where present; where Bitbucket sends only
`X-RateLimit-NearLimit`, it counts a fifth of the limit left when that is true and the whole limit
otherwise, resetting an hour later. `api` offers GETs under the repository to CI plugins; pushes go
to `https://bitbucket.org/<workspace>/<repo>.git` as `x-token-auth` for an access token,
`x-bitbucket-api-token-auth` for an API token (whose account is an email address), or the account
for an app password; links use `/src`, `/commits`, and `/pull-requests`; comments are capped at
32,768 characters. It follows a list's `next` page only under the API, posts no check runs, and
has no `cloneUrl` or app setup: the daemon clones a Bitbucket repository from its remote URL in
`repositories`.

### CiProvider

```ts
interface CiProvider {
  id: string; // 'github-actions'
  detect(fs: FileSystem): Promise<boolean>; // feeds RepoFacts.ci
  event?(env: CiEnv): Promise<CiEvent | undefined>; // for --ci: which pull request
  summary?(env: CiEnv, markdown: string): Promise<void>; // the job summary, if the CI has one
  workflow?: CiWorkflow; // init: the tolva workflow in this CI's syntax
  dependencyUpdates?: DependencyUpdateReader[]; // review: updates in this CI's configuration
  artifacts?(context: CiArtifactContext): ArtifactSource; // the CI contract artifacts of a commit
  running?(context: CiArtifactContext): Promise<boolean>; // a run of the commit is unfinished
  artifactSetup?: { path: string; snippet: string }; // init: storing them without a tolva workflow
  failedLogs?(context: CiLogContext): Promise<CiJobLog[]>; // the full logs of failing checks' jobs
}

interface CiLogContext extends CiArtifactContext {
  checks: readonly string[]; // the names of the failing checks on the commit
}

interface CiJobLog {
  check: string; // the check the job reports as
  job: string; // the CI's job id
  url?: string;
  steps: { name: string; lines?: { start: number; end: number } }[]; // failing steps, 1-based lines
  text: string; // the full log, as the CI keeps it; the host redacts and caps it
}

interface CiArtifactContext {
  sha: string;
  remote: string | undefined; // the origin URL
  forge: ForgeApi | undefined; // the forge's authenticated reads, for a CI the forge hosts
  env: CiEnv;
  settings: unknown; // the owner config's `ci.<id>` section, such as `ci.circleci`
}

interface ForgeApi {
  forge: string; // the forge provider's id
  json<T>(path: string): Promise<T>; // GET, relative to the repository
  bytes(path: string): Promise<Uint8Array>;
}

interface CiWorkflow {
  path: string; // where init writes it
  uses: string[]; // references it pins before rendering
  pins: Record<string, string>; // pins known without a lookup
  packages?: Record<string, { registry: string; name: string }>; // a reference's published package
  app?: { uses: string[]; secrets: { name: string; value: string }[] }; // posting as the forge app
  setup?: string[]; // init's body: what the owner sets up in the CI first (Markdown lines)
  render(input: {
    defaultBranch: string;
    pins: ReadonlyMap<string, string>;
    recipe?: WorkflowRecipe;
    app?: boolean; // init: the repository acts as an installed app
  }): string;
}
```

`detectFacts` lists the providers that detect themselves (`quality:check`, `quality:fix`, and
`repo:modules` pass the loaded registry's); `verify --ci` takes the pull request from the first
provider with an event and hands the report to every `summary`; `init` writes the workflow
of the first detected provider that has one, around the ecosystem's CI steps (`ciRecipes`). Example:
`github-actions` detects `.github/workflows/*.{yml,yaml}`, reads `GITHUB_EVENT_PATH`, appends to
`GITHUB_STEP_SUMMARY`, and renders `.github/workflows/tolva.yml`; `circleci` detects
`.circleci/config.yml`, reads the pull request from `CIRCLE_PULL_REQUEST` (or `CIRCLE_PR_NUMBER` for
a fork's), and renders `.circleci/tolva.yml` beside the repository's config, which init keeps: an
orb-free `test` job runs the recipe's `run` steps in a CircleCI image of the recipe's `runtime`
(`CiRecipe.runtime`, a runtime name and the shell commands that stand for its setup actions; the
images are pinned by digest, and a recipe without a runtime or with one CircleCI has no image for is
left out), drops its `uses` steps, and stores the reports under the contract's names; `measure`,
`verify`, and `record` run `npx @tolva/cli@<version>` of the release init pins (where the forge cannot
read tolva's releases, as on GitLab, from the `latest` version of `@tolva/cli` that an ecosystem's
`releaseHistories` reads for the registry `packages` names, unless registry lookups are off; else
the major line), hand the bundle on
through the workspace and store it as the `tolva-measure` artifact, and read the forge and CircleCI
tokens from a context named `tolva`. Its `setup` tells the owner to add a pipeline for the file and
the context. With `app`, `github-actions` adds an
`actions/create-github-app-token` step reading the `TOLVA_APP_ID` and `TOLVA_APP_PRIVATE_KEY`
secrets and passes its token to the tolva step; `init` asks for it only when the app is installed. A CI plugin also carries the modules that check its
configuration: `actions`, `ci`, and `workflows` (actionlint and zizmor) in `github-actions`,
`circleci` in `circleci`, `gitlab-ci` in `gitlab-ci`, `bitbucket-pipelines` in
`bitbucket-pipelines`. All four also register an ecosystem whose `runtimeConfigs` name their
configuration files, so the `runtime` module reads the runtimes their setup steps and images pin. Verify, Improve, and `quality:record` read artifacts from the CI providers detected for the
repository, in registry order: each artifact comes from the first provider that has it, and a
provider that fails counts as having none. `github-actions` reads the commit's completed workflow
runs through the forge's `api` (`Forge.api`, a read-only capability; only the `github` forge offers
it), and its `running` tells Verify that a run of the merge base is queued or in progress, so Verify
waits for the base's bundle (a provider without `running`, or one that fails, counts as finished); `circleci` finds the commit's pipelines through the CircleCI v2 API (the project slug is
`ci.circleci.project`, or `gh/<owner>/<name>` and `bb/<owner>/<name>` from `origin`), lists the
artifacts of their jobs, and downloads the files stored under a contract name, such as
`tolva-coverage/lcov.info`, from the newest pipeline that stored any. `gitlab-ci` detects
`.gitlab-ci.yml`, takes the merge request of a merge request pipeline from `CI_MERGE_REQUEST_IID`,
and reads artifacts through the `gitlab` forge's `api`: the files a job kept under a contract name
in its artifacts archive, from the newest finished pipeline of the commit that kept any. It renders
`.gitlab/ci/tolva.yml`, which `.gitlab-ci.yml` includes (its `setup` says how): a `tolva-test` job
runs the recipe's commands in a Docker official image of the runtime, pinned by digest (as root, so
`sudo` is dropped from the setup commands, and with `jq` added to the Go image), and keeps the
reports under the contract's names; `tolva-measure` takes them through `needs` (`--ci --artifacts
.`) and keeps the bundle as a job artifact, which `tolva-verify` (merge request pipelines) and
`tolva-record` (the default branch, in a `tolva-history` resource group) read. tolva's jobs run in
the Node image with the whole history (`GIT_DEPTH: 0`), set `GITLAB_HOST` to the instance's host so
the forge recognizes a self-managed origin, and read `GITLAB_TOKEN` from the CI/CD variables. Its
`gitlab-ci` module checks `.gitlab-ci.yml`: includes that can change under the pipeline (a project
not pinned to a commit, a remote without `integrity`, a component without an exact version) and
jobs that still choose pipelines with `only`/`except`.
`bitbucket-pipelines` detects `bitbucket-pipelines.yml`, takes the pull request of a pull request
pipeline from `BITBUCKET_PR_ID`, and reads artifacts through the `bitbucket` forge's `api`:
Pipelines keeps a step's artifacts only for later steps and offers no API to read them, so its
`artifactSetup` zips the reports under their names into `tolva-<commit>.zip` and uploads it to the
repository's Downloads, and the provider reads the files under a contract name from that archive.
It renders `.bitbucket/tolva-pipelines.yml`, whose step definitions and pipelines the owner copies
into `bitbucket-pipelines.yml`, since Pipelines reads no other file (its `setup` says how): a
`tolva-test` step runs the recipe's commands in the same Docker official images as `gitlab-ci`
(the image table and the script and report-copy helpers are shared in `@tolva/plugin`), keeps the
reports under the contract's names as step artifacts, and ignores its own failure (`on-fail:
strategy: ignore`) so the pipeline goes on to measure; `tolva-measure` reads them (`--ci
--artifacts .`), zips every `tolva-*/` directory with its bundle into `tolva-<commit>.zip`, and
uploads it to Downloads, which is where Verify finds the base's bundle; `tolva-verify` (pull request
pipelines) and `tolva-record` (the default branch, in a `tolva-history` concurrency group) read the
bundle step artifact. tolva's steps run in the Node image with the whole history and read
`BITBUCKET_TOKEN` from a secured repository variable. Its `bitbucket-pipelines` module checks
`bitbucket-pipelines.yml`: images anywhere in it not pinned by digest, and pipes not at an exact
version (a `docker://` pipe not by digest). The CircleCI token is
`ci.circleci.token` in the owner config or `CIRCLE_TOKEN`, sent only to CircleCI hosts over https;
it never appears in errors and agents never receive it. `init` shows `artifactSetup` in the pull
request body when the detected CI has no workflow, and the workflow's `setup` when it has one. The
[CI contract](ci-contract.md) stays the same: artifact names and formats do not depend on the CI.

Revise reads the logs of the failing checks on a head through `failedLogs`
([revise](../stages/revise.md#repairing-failing-checks)): a provider returns each failing job's full
log with the check it reports as and its failing steps, and the host (`ciFailedLogs` in
`@tolva/runtime`) masks secrets, keeps at most ten logs of 4 MiB each, and writes them to files the
agent reads; a provider that fails gives none. `github-actions` reads the commit's completed workflow
runs through the forge's `api`, takes the newest failing job named after each failing check
(`/actions/runs/<run>/jobs?filter=latest`, whose failed steps it names), and downloads its log
(`/actions/jobs/<job>/logs`); the first failing step's range runs from the `##[group]Run` line of
the step holding the first `##[error]` to the line before the next step. `gitlab-ci` reads the
newest finished pipelines' failed jobs named after the failing checks (every job reports as a commit
status of its name) and their traces (`/jobs/<job>/trace`); the failing step is the section started
last before `ERROR: Job failed`. `circleci` and `bitbucket-pipelines` have no `failedLogs` yet: a
failing check there is listed to the agent by name, without a log.

### AgentRunner

```ts
interface AgentRunner {
  id: string; // 'claude'
  command: string; // must be on the PATH to be picked
  envPrefixes?: string[]; // its own login and configuration variables: 'ANTHROPIC_', 'CLAUDE_'
  create(env: Record<string, string>, options?: { model?: string }): Agent; // runs the agent contract's task
}
```

`options.model` is the model a recipe chose for a task kind (`recipes.<workType>.agents`,
[recipe configuration](../work/configuration.md)); a runner passes it to its command
(`claude --model`, `codex exec --model`) and uses the command's default without it.

An `AgentResult` carries the `usage` its command reported, normalized at the plugin boundary:
`inputTokens` (every input token, the cached ones included), `outputTokens`, `cacheReadTokens` and
`cacheWriteTokens` (parts of the input), and `costUsd` when the command reports a cost, plus the
`model` that answered. `claude` reads them from the `result` event of `--output-format stream-json` (`usage`, `total_cost_usd`,
the main model of `modelUsage`); `codex` from the `turn.completed` event of `exec --json` (no cost,
and the model the recipe asked for). Each plugin keeps a recorded output of its command as a test
fixture (`src/recorded/`).

It also carries the call's `billing`, normalized the same way: `mode` (`subscription` for a
flat-rate plan the CLI is logged in to, `metered` for an API key or a cloud provider), the `plan`
when the CLI names it, and the plan's rate-limit `windows` after the call (`name`: `session` for the
5-hour window, `weekly`, or another the CLI names; `usedPercent`; `resetsAt`; `windowMinutes`).
`claude` runs with `--output-format stream-json --verbose` and reads the mode from the `init`
event's `apiKeySource` (`none` for a claude.ai login) and the providers of `modelUsage` (Bedrock and
Vertex are metered), the windows from its `rate_limit_event`s (`unifiedWindows`, utilization 0 to
1), and the plan once per runner from `claude auth status --json`, keeping only
`subscriptionType`. `codex exec --json` reports no rate limits, so `codex` reads the last
`token_count` of the thread's session rollout under `$CODEX_HOME/sessions` (else `~/.codex`):
`rate_limits.plan_type` for a ChatGPT login (none for an API key), and `primary` and `secondary`
`used_percent`, `window_minutes`, and `resets_at`. A runner that cannot tell leaves `billing` out,
and the call counts as metered.

Built in: `claude` and `codex`, in `packages/plugins/agents/`. The `Agent` contract (`Agent`,
`AgentPrompt`, `AgentResult`) is published in `@tolva/plugin`; `@tolva/agents` keeps the runtime
(the process runner, the environment allowlist, `runTask` from task to report);
an `Agent` declares `capabilities.structuredOutput` when it takes the reply schema natively, and each runner
gets the base allowlist plus its own `envPrefixes`, and forge credentials are dropped regardless:
`@tolva/agents` always drops `GIT_`, `TOLVA_`, `GH_`, `GITHUB_`, `GITLAB_`, and `SSH_AUTH_SOCK`, and
`pickAgents` adds the `credentialEnvPrefixes` of every registered forge, so a forge plugin can widen
the deny list but never narrow it. `AgentName` becomes `string`, `agents.order` in the owner config
names runner ids, and `pickAgents` filters the loaded registry's runners instead of a fixed map:
every command that runs an agent (`stage:build`, `stage:review`, `stage:improve`, `stage:revise`,
`feature:cases`, `repo:triage`, `repo:init --draft`) passes them, and nothing defaults to the built-ins. A runner implements
the [agent contract](agent-contract.md); tolva still owns every write.

### ExternalReviewer

```ts
interface ExternalReviewer {
  id: string; // 'coderabbit'
  read(forge: ForgeView, pull: number, head: string): Promise<ReviewOutcome | 'waiting'>;
}
```

Example: `coderabbit` waits until its `CodeRabbit` gate leaves `pending`, reports `error` when the
gate is not `success`, and turns open, current comments by `coderabbitai[bot]` into findings by
their severity label ([integrations](integrations.md#coderabbit)). `copilot` waits for a
submitted review of the head and `greptile` for its gate or its summary of the head
([Copilot](integrations.md#copilot-code-review), [Greptile](integrations.md#greptile)).
The outcome's `reviewer` is the id (fingerprints and the run log use it); its optional
`reviewerName` (`CodeRabbit`, `Copilot`, `Greptile`) is what the review comment shows. Refutation is not part of the contract: tolva runs it on any reviewer's findings when `review.refuteExternal` is set. `tolva`
stays the own reviewer and is not an entry; `review.code` accepts `tolva` plus any registered id.

### UpdateBot

```ts
interface UpdateBot {
  id: string; // 'dependabot'
  owns(pull: { author: string; headRef: string }): boolean; // origin: dependency
  rebase(pull: PullRequestDetails): Repair | undefined; // a comment or a body edit
  config?: {
    name: string; // 'Dependabot', for messages
    covers(fs: FileSystem): Promise<'all' | { path: string; ecosystems: string[] } | undefined>;
    add?(fs: FileSystem, ecosystem: string): Promise<FileEdit[]>;
  };
}
```

Built in: `dependabot` (author `dependabot[bot]`, comments `@dependabot rebase`, reads and extends
`.github/dependabot.yml`) and `renovate` (author `renovate[bot]`, ticks the `rebase-check` box, and
any Renovate configuration covers every ecosystem). `originOf` asks the bots, so a new bot gets the
dependency budget and land rules without touching Verify. The `repository` module reads the bots as
`bots` in its provider context: `repository/uncovered-ecosystem` reports the update ecosystems no
configuration lists (none once one covers `all`), names the bots in its message, and its fix asks the
first bot with `add`. `runCheck` and `planFixes` take the registry's bots as they take ecosystems.

### Ecosystem

An ecosystem bundles the language-specific parts of one language. Each part is optional; the
contracts are in `packages/plugin/src/ecosystem.ts`.

```ts
interface Ecosystem {
  id: string; // 'javascript'
  markers?: Marker[]; // facts: file or glob (optionally its first line) → language, package manager, test runner
  runtimes?: RuntimeSpec[]; // version files, setup key, images, end-of-life lines
  runtimeConfigs?: string[]; // globs of files whose setup keys and image tags `runtime` reads
  lockfiles?: {
    path: string;
    packageManager: string;
    parse?(text: string): Locked[]; // { name, version, environment? }: environment when the lockfile
    // splits a package's versions by environment (uv and Poetry markers, NuGet target frameworks,
    // Gradle and sbt configurations), which are not duplicates
    // what the manifests declare; reads the manifests through fs when the lockfile does not record
    // them (yarn v1: package.json files, Poetry: pyproject.toml)
    declared?(text: string, fs: FileSystem): DeclaredPackages | Promise<DeclaredPackages>; // { direct, workspace }
    // where the manifests call for it, read statically (go.sum beside a go.mod that requires modules);
    // `lockfile/missing` reports the paths absent
    expected?(fs: FileSystem): Promise<string[]>;
    // declared dependencies it does not lock, by name; `lockfile/out-of-date` reports them
    unlocked?(text: string, fs: FileSystem): string[] | Promise<string[]>;
  }[];
  releaseHistories?: ReleaseHistorySource[]; // registry documents that date locked packages (libyear): npm, crates.io, PyPI;
  // `install(name, version)` gives the command that installs a CLI package for the user (npm:
  // `npm install --global`), which `operate:daemon --self-update` runs when tolva came from there
  linters?: {
    language: string;
    covers?: string[];
    configs: string[];
    inline?(fs): Promise<boolean>;
  }[];
  updateEcosystems?: Record<string, string>; // package manager → Dependabot ecosystem
  ciRecipes?: CiRecipe[]; // steps that test it and write lcov and JUnit; `licenses(facts)` replaces
  // the syft SBOM step with a license listing when syft cannot read licenses (pnpm, Cargo, pip, Go, Bundler)
  testFiles?: RegExp[]; // test paths beyond the language-neutral pattern
  dependencyUpdates?: DependencyUpdateReader[]; // bumps in a diff, for the dependency review
  manifestEdits?: ManifestEdit[]; // how a manifest drops a dependency, for `unused/dependency`
  commands?: PackageManagerCommands[]; // repair commands deterministic fixes run
  coverage?: CoverageCommand[]; // tests with coverage, to re-measure an agent's tests
  sourceExtensions?: string[]; // 'py': the files `sourceFiles` reads
  generatedSuffixes?: string[]; // '.d.ts': files its tools generate, which `isGenerated` skips
  typeEscapes?: TypeEscapeSpec[]; // what `types/escapes` counts
  moduleRules?: ModuleRules[]; // rules joined to a check module under its id
  commentMarkers?: CommentMarkers[]; // how comments start in its files, for `notes`
  runtimeHints?: RuntimeHinter[]; // setup, smoke, start, and health commands `repo:init` suggests
  release?: ReleaseSupport; // the version in its manifests, and a pack → install → load smoke
  apiEntries?(fs): Promise<string[]>; // where the public API starts: package exports, lib.rs, __init__.py
  workspacePackages?(fs): Promise<WorkspacePackage[]>; // its workspace's members: name, path, internal dependencies
}

interface ReleaseSupport {
  // root manifests that declare a version, read and rewritten as text (only the version changes)
  bump?: {
    file: string;
    version(text): string | undefined;
    bump(text, version): string | undefined;
  }[];
  // steps with no shell: `root` at the candidate head, `scratch` in an empty directory outside it
  pack?: {
    id: string;
    applies(facts, fs): Promise<boolean>;
    steps(directory, fs, facts): Promise<PackStep[]>;
  }[];
}

interface RuntimeHinter {
  id: string; // 'package-json'
  // read from files alone, nothing is run: an install without the packages' scripts, entry point
  // checks such as a declared bin's `--help`, a start command, and a declared health probe
  hints(
    fs: FileSystem,
    facts: RepoFacts,
  ): Promise<{
    setup?: string;
    smoke?: { name: string; run: string }[];
    start?: string;
    health?: string;
  }>;
}
// Built in: package.json (pnpm/npm/yarn install with scripts off, `bin` → `node <path> --help`,
// `scripts.start`), a Dockerfile HEALTHCHECK probing localhost, `go mod download`, and
// `cargo fetch --locked`. `repo:init` chains the setups, lists the smoke checks, and adds a start
// followed by the health probe only when both are declared.

interface TypeEscapeSpec {
  language: string; // the language fact the `types` module applies to, 'typescript'
  extensions: string[]; // 'ts', 'tsx', 'mts', 'cts'
  code: RegExp; // matched outside comments and strings: `: any`
  directive: RegExp; // matched anywhere: `@ts-ignore`
  comment: string; // the line comment marker, '//'
}

interface ModuleRules {
  module: string; // 'manifest'
  providers?: Provider[]; // what the rules read beyond the module's own providers
  rules: Rule[]; // their signals keep the module's id
  feeds?: string[]; // rules the module already has that read the providers too: 'unused/file'
  ignoreFiles?: IgnoreFile[]; // where the providers' tools read ignores, joined to the module's
}

interface StrictSetting {
  path: string; // the configuration file that leaves it off
  line?: number;
  setting?: string; // 'Nullable', when one file can leave several off; keys the finding with path
  message: string; // 'nullable reference types are not enabled'
} // what a provider fed to `types/strict-off` returns

interface UnusedItem {
  kind: 'file' | 'export' | 'type' | 'dependency' | 'devDependency';
  path: string; // the file, or the manifest that declares a dependency
  name: string;
  line?: number;
} // what a provider fed to `unused` returns

interface LintSpec {
  id: string; // 'lint/ruff'
  summary: string;
  brief: string;
  provider: Provider<AnchoredFinding<LintFinding>[]>; // line findings with the tool's byte edits
  ignoreFiles?: IgnoreFile[];
} // lintRules(spec): the ModuleRules that join a linter and its one rule to `lint`

interface ManifestEdit {
  file: string; // 'package.json'
  without(text: string, field: string, name: string): string | undefined;
}

interface CommentMarkers {
  extensions?: string[]; // 'py'
  names?: string[]; // 'Gemfile'
  inline: string[]; // start a comment anywhere outside a string: '#'
  leading?: string[]; // start a comment only at the start of a line: '*' in a block comment
} // `cLikeComments` and `hashComments` in @tolva/plugin are the common ones

interface PackageManagerCommands {
  packageManager: string; // the fact, 'pnpm'
  tool: string; // the executable; fixes are skipped and doctor warns when it is missing
  dedupe?(duplicate: { name: string; versions: string[] }): FixCommand[];
  syncLockfile?(): FixCommand[]; // after a manifest edit, without installing or running scripts
  update?(update: PackageUpdate): FixCommand[]; // lockfile only, within the declared ranges
}
// Every command runs without repository code: lifecycle scripts, plugins, hooks, builds, and
// committed releases are switched off by the tool's flags, or the manager has no commands.
// Built in: pnpm, npm, cargo (dedupe, sync, update), gomod (go get + go mod tidy), uv
// (--no-build), composer (--no-scripts --no-plugins); yarn, bundler, poetry, nuget have none.
// The vulnerabilities rule finds them by lockfile name, or by a marker naming the package
// manager for a manifest OSV-Scanner reads (go.mod); an update with no commands goes to an agent.

interface PackageUpdate {
  name: string;
  from: string; // the locked version
  to: string; // at least this version
  directory: string; // where the lockfile is, '' for the root
}

interface CoverageCommand {
  id: string; // 'javascript-vitest'
  applies(facts: RepoFacts, fs: FileSystem): Promise<boolean>;
  // run in order at the root, no shell, agent environment; the last runs the tests and writes a
  // report a registered format reads into `directory`, outside the repository (created first)
  commands(directory: string, facts: RepoFacts): FixCommand[];
  files?(directory: string): Record<string, string>; // written into `directory` first: an init script
  reports?: string[]; // globs of reports the tool only writes inside the repository (target/, coverage/)
}

interface DependencyUpdateReader {
  ecosystem: string; // 'npm', the update's `ecosystem`
  name: string; // 'npm', for messages
  read(file: {
    path: string;
    added: string[];
    removed: string[];
    hunks?: string[][];
    base?: string; // the whole file at the merge base, when the host read it
    head?: string; // the whole file at the pull request head
  }): DependencyUpdate[];
  references(name: string): string[]; // how code names the package, for the usage search
  ignore?: string[]; // files that only list versions; no usage search reads them
  upstream(update: DependencyUpdate, tools: UpstreamTools): Promise<UpstreamFacts>;
}

interface UpstreamTools {
  run(command: string, args: string[]): Promise<string>; // a local command, such as `npm diff`
  compare(slug: string, from: string, to: string): Promise<ChangedFile[]>; // the forge's compare
  fetch(url: string, headers?: Record<string, string>): Promise<Uint8Array>; // https GET, timed out and size-capped
  read?(path: string): Promise<string | undefined>; // a repository file at the pull request head (.gitmodules, vcpkg.json)
}
```

| Part                | Read by                                                                     | Built-in data                                                                            |
| ------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `markers`           | `detectFacts(fs, ecosystems)`                                               | every ecosystem plugin                                                                   |
| `runtimes`          | the `runtime` module                                                        | all but `rust`                                                                           |
| `runtimeConfigs`    | the `runtime` module, with `.tool-versions`                                 | `docker` (Dockerfiles); `github-actions`, `circleci` (CI plugins)                        |
| `lockfiles`         | `lockfiles` provider; `generatedPaths`; `secrets`; `stage:revise` conflicts | parsers in all; `expected`, `unlocked` in all but JS, Rust, Swift, Elixir                |
| `linters`           | `manifest/no-linter`                                                        | every language ecosystem but `rust` and `shell`                                          |
| `updateEcosystems`  | `repository/uncovered-ecosystem`, by package manager and CI facts           | every ecosystem plugin; `github-actions` (CI plugin)                                     |
| `ciRecipes`         | `tolva init`, rendered by the CI's workflow                                 | `javascript`, `python`, `go`, `rust`, `dotnet`                                           |
| `testFiles`         | `testFiles(ecosystems)`: evidence, budget, tampering                        | `jvm` (`Test.kt`, `Test.java`)                                                           |
| `dependencyUpdates` | `stage:review`'s dependency review                                          | every ecosystem plugin                                                                   |
| `manifestEdits`     | `unused/dependency` fixes, by the manifest's file name                      | `javascript` (package.json), `rust` (Cargo.toml)                                         |
| `commands`          | `lockfile/duplicate-versions` and `unused/dependency` fixes; `repo:doctor`  | `javascript` (pnpm, npm), `rust` (cargo)                                                 |
| `coverage`          | `stage:improve` re-measuring `coverage/lines` fixes                         | every language ecosystem ([support](../../support.md#coverage-re-measurement))           |
| `sourceExtensions`  | `sourceFiles` (`types`, `metrics`)                                          | `javascript`, `python`, `ruby`, `go`, `jvm`, `rust`                                      |
| `generatedSuffixes` | `isGenerated(path, ecosystems)`: source files, clones, notes, secrets       | `javascript` (`.d.ts`)                                                                   |
| `typeEscapes`       | `types/escapes`; the `types` module applies to their languages              | `javascript` (TypeScript), `python`                                                      |
| `moduleRules`       | the plugin registry, which joins them to the module with that id            | `javascript`, `rust`, `python`, `go`; `types` in `jvm`, `dotnet`, `php`, `swift`, `dart` |
| `commentMarkers`    | `notes`, before its own file formats (YAML, TOML, HTML, SQL, ...)           | every language ecosystem; `docker` (Dockerfile)                                          |
| `release.bump`      | `stage:release`, writing the candidate's version into the root manifests    | `javascript` (package.json), `rust` (Cargo.toml `[package]`, `[workspace.package]`)      |
| `release.pack`      | `stage:verify` on a release candidate: pack, install without scripts, load  | `javascript` (`npm pack` or `pnpm pack`, `npm install --ignore-scripts`, `import()`)     |

Modules read the registered ecosystems as `ecosystems` in their provider context and rule input
(and as the second argument of `appliesTo`); the cli passes the registry's ecosystems to
`detectFacts` (with the CI providers), `runCheck`, `generatedPaths`, and the `init` workflow. Load order is the precedence:
the built-ins are `javascript`, `python`, `ruby`, `go`, `jvm`, `php`, `rust`, `dotnet`, `docker`, `shell`, so fact
values list in that order and the first applicable CI steps (`ciRecipes`) win. Example: `ruby` declares
`Gemfile` and `Gemfile.lock` markers, the Ruby runtime spec, `.rubocop.yml` and `.standard.yml`
linter configs, `Gemfile.lock` by name, and `bundler` → `bundler`.

Core keeps only the language-neutral test pattern (`tests/`, `__tests__/`, `.test.`, `_spec.`);
`testFiles(ecosystems)` adds the registered patterns and the callers pass the result to
`readEvidence`, `outsideBudget`, `transitionFindings`, and the change summary. `stage:review` asks
the readers of the registered ecosystems, then of the CI providers (`github-actions` reads workflow
`uses:`), for the updates in a diff, and each reader looks upstream: `npm diff` and install hooks for
`npm`, the forge's compare for Actions, and for `pip`, `cargo`, `gomod`, `bundler`, `composer`
(Packagist p2 metadata and the zip dists), `nuget` (nuspec and `.nupkg` from nuget.org's flat
container), and `maven` (poms and jars from Maven Central or Google's Maven repository; classes are
listed by name, never decompiled) the registry's release metadata and a diff of the two published
archives, fetched through `tools.fetch` and unpacked in process (`untar`, `unzip`, `treeDiff` from
`@tolva/plugin`) without running package code. `docker` reads Dockerfile `FROM` lines (a tag or
digest change of the same image and stage, with the `ARG` defaults the hunks show substituted) and
compose `image:` lines, and compares the two versions' linux/amd64 image
manifests and config blobs from the registry HTTP API (an anonymous pull token on Docker Hub and
ghcr.io): created date, platforms, runtime settings, labels, and layer count and size, never
pulling a layer. `stage:review` hands each reader the whole base (merge base) and head blob of a
changed file with its hunks (for up to 100 changed files), and readers compare the entries they parse
from both (`blobUpdates`): `[[package]]` lockfiles (`tableUpdates`), Gemfile.lock specs, composer.lock,
packages.lock.json, and Pipfile.lock as JSON, gradle.lockfile lines, version catalog libraries with
`version.ref` resolved from `[versions]`, pom.xml blocks with `${property}` versions resolved from
`<properties>`, and MSBuild package elements with `$(Prop)` resolved from the same file. Without both
blobs a reader falls back to the hunks: a `[[package]]` lockfile names a changed `version` line by the
`name` line before it in the hunk, and JSON and XML files whose entries name themselves before their
version use the same walk with their own key lines (`keyedUpdates`), so an entry whose key falls
outside the hunk's context is not read. A pull request with no update any reader finds is skipped
with a fixed reason (`no supported dependency update found`); the check run's summary lists the
readers. An update that a manifest and its lockfile both show is
reviewed once.

The `github-actions` CI plugin also registers an ecosystem, `github-actions`, whose only part maps
the CI fact to its update ecosystem. The JavaScript rules of other modules are module rules of
`javascript`: `manifest/missing-license` and `manifest/no-test-script` with their `package-manifests`
provider; the registry (and `signalsOf` in tests) appends them to the `manifest` module, so their
ids and fingerprints stay the same. `types/strict-off` is the `types` module's own rule, fed like
`unused`: each ecosystem adds a provider that reads its compiler or checker settings from
configuration files and returns the `StrictSetting`s that are off (`{ path, line?, setting?,
message }`), and the rule reports each, keyed by path and setting. `tsconfig` (`javascript`) leaves
`setting` out, so its fingerprint is the one it had as a JavaScript rule; `jvm-warnings` and
`sbt-warnings` (`jvm`), `msbuild-strictness` (`dotnet`), `php-checker-level` (`php`),
`swift-concurrency` (`swift`), and `dart-strict-modes` (`dart`) name theirs. Each provider applies
to its languages, and the module applies where one of them does. `knip` (`javascript`) and
`cargo-machete` (`rust`) are providers the ecosystems feed to the
`unused` module: their module rules add no rule but name the module's rules they feed (`feeds`), and
the generic rules read the `UnusedItem`s of the fed providers, so a language adds unused-code
detection by adding a provider. `knip`'s ignore files join the module the same way. `ruff`
(`python`) and `golangci-lint` (`go`) join the `lint` module through `lintRules` from
`@tolva/plugin`: each adds its provider with one generic rule over its `LintFinding`s, under the
rule id `lint/<tool>` it had in the check plugin, so ids and fingerprints stay the same; the `lint`
module itself names no tool and applies where one of the added providers does. ruff's ignore files
join with it. The `docker`
plugin carries the `container` module (base image pins, the root user, hadolint). `secrets` skips the lockfiles the ecosystems name, in any directory, and `stage:revise`
regenerates a conflicting file with `revise.lockfile` when its name is one of them.

Still naming a language or vendor outside the plugin that owns it:

- `@tolva/plugin`: the launcher names `npx` and `uvx` (`ToolLauncher`), which the cli's tool runner
  implements; the registries their packages come from are plugin `releaseRegistries`.
- `@tolva/agents`: the default credential prefixes (`GH_`, `GITHUB_`, `GITLAB_`) every agent
  environment drops, kept on purpose as a floor under the forges' `credentialEnvPrefixes`.
- The cli: the deprecated top-level `github:` owner config section, still read as `forges.github`.
- `notes`: the comment markers of file formats (YAML, TOML, HTML, CSS, SQL, ...) and of languages
  without an ecosystem plugin (Lua, Haskell, Erlang, ...); the ecosystems declare their own.
- `runtime`: `.tool-versions`, which version managers read for every language.

### ReleaseRegistry

```ts
interface ReleaseRegistry {
  id: string; // 'npm': what `ToolReleases.registry` names
  launcher?: ToolLauncher; // 'npx': tools it launches need no `releases`
  latest(name: string, lookup: { fetch; env }): Promise<string>; // without a leading `v`
}
```

Where tools publish new versions, for `scripts/tool-pins.ts`. Built in: `github` (the forge
plugin, reading `GITHUB_TOKEN` or `GH_TOKEN` for the rate limit), `npm` (`javascript`, for `npx`),
`pypi` (`python`, for `uvx`), and `crates` (`rust`). `jsonReleaseRegistry` builds one from a URL and
the place of the version in the JSON answer.

### ReportFormat

```ts
interface ReportFormat<Record> {
  id: string; // 'cobertura'
  artifact: string; // 'tolva-coverage' | 'tolva-tests' | 'tolva-findings' | 'tolva-sbom'
  sniff(path: string, text: string): boolean; // by extension and root element
  parse(text: string): Record[]; // the artifact's normalized shape; a throw counts as none
  write?(records: Record[]): string; // the format tolva converts the artifact's other formats into
}

interface ReportSource {
  read(artifact: ReportArtifact): Promise<ReportShapes[ReportArtifact][]>;
}
```

The artifact names (`reportArtifacts`) and their normalized shapes (`FileCoverage`, `TestCase`,
`ToolFinding`, `SbomComponent`) are tolva's own contract and live in `@tolva/plugin`. Each file of
an artifact is parsed by the first format of that artifact whose `sniff` accepts it. Providers read
`ProviderContext.reports`; the cli builds the source from the registry's formats. Example:
`tolva-coverage` has `lcov` and `cobertura`; the coverage provider and Verify's patch coverage read
normalized coverage, so neither knows a format; the `go` and `jvm` plugins add `go-coverprofile`
and `jacoco`, so their tools' own reports need no conversion. `tolva-sbom` has `cyclonedx`, which also writes, and
license listings from the ecosystem plugins: `pnpm-licenses` (`pnpm licenses list --json`),
`cargo-metadata` (`cargo metadata`), `pip-inspect` (`pip inspect`), `go-module-licenses` (Go
modules with their license files), and `gem-metadata` (installed gems' YAML specifications); `quality:sbom` converts a
listing in any format of the artifact into the CycloneDX tolva keeps.

### Notifier

```ts
interface Notifier {
  id: string; // 'webhook'
  send(notification: Notification, context: NotifierContext): Promise<void>; // throws on failure
  interval?(config: NotifierContext['config']): number | undefined; // least ms between messages
}

interface Notification {
  title: string; // 'o/r pull/154 needs a decision', or 'tolva: 3 things need you' for a digest
  digest: boolean;
  items: NotificationItem[]; // { key, reason, repo, subject, text, where?, at }
}

interface NotifierContext {
  config: Readonly<Record<string, unknown>>; // the channel's settings from the owner config
  fetch: typeof fetch; // injected, so tests pass a fake
}
```

A notifier is a channel that tells the owner when tolva stops for a person
([notifications](decisions.md#notifications)). tolva decides what to send and when (dedupe, digest,
quiet hours) and records the outcome; the notifier only formats and posts one `Notification`. Its
settings come from its channel in the owner config's `notifications.channels`, unvalidated, and it
must keep them (URLs, secrets) out of what it throws: `postJson` in `@tolva/plugin` fails with the
status only, and the daemon masks configured strings in errors anyway. Examples: `webhook` POSTs the
notification as JSON (`schema: tolva.notification/v1`) to `url`, signed with HMAC-SHA256 in
`X-Tolva-Signature: sha256=<hex>` when `secret` is set; `slack` posts a header and one line per item
(at most 20) to an incoming webhook `url`; `email` sends plain text over SMTP with TLS or STARTTLS,
credentials from the environment variables the channel names; `desktop` shows a toast with the
platform's own command. A notifier that must not flood a channel returns its least time between two
messages from `interval`, which may throw on a bad setting so the daemon refuses to start; tolva then
holds the channel's items until that time has passed and sends them together
([notifications](decisions.md#notifications)).

### EventKindSpec

```ts
interface EventKindSpec {
  id: `${string}:${string}`; // '<plugin>:<kind>', never one of tolva's own run log kinds
  version?: number; // the payload's `v`, 1 when omitted
  payload: { parse(value: unknown): unknown }; // throws on a payload that does not match; zod fits
}
```

A plugin adds a [run log](../structure/run-log.md) kind by registering its payload schema; the run
log appends an event of that kind only after `payload.parse` accepts it, and rejects any kind that
is neither tolva's nor registered. `pluginIssues` rejects an id without the `<plugin>:` prefix.

### Topic

```ts
interface Topic {
  id: string; // '<plugin>:<topic>', in letters, digits, `.`, `_`, `@`, and `-` on each side
  options: DecisionOption[]; // { verb, argument?, stops?, summary? }
  answeredBy: 'writers' | 'owners';
  default: { verb: string; afterDays?: number }; // `wait` keeps the decision open
}
```

A plugin adds a [decision](decisions.md#topics) topic the way tolva registers its own. The id goes
into decision markers and fingerprints, so `pluginIssues` rejects one without the `<plugin>:` prefix
or with other characters, and a plugin topic never shadows a built-in one: `topicOf` looks at the
built-in topics first. `stage:decide`, `repo:decisions`, and the daemon's decision deadlines resolve
registered topics like built-in ones. A plugin asks one with an [asker](#asker).

### Asker

```ts
interface Asker {
  id: string; // unique among askers, '<plugin>:<name>' by convention
  topic: string; // the plugin's own topic, or a built-in one
  ask(input: AskInput): DecisionAsk[] | Promise<DecisionAsk[]>;
  apply?(resolution: DecisionResolution): DecisionWrite[] | undefined;
}

interface AskInput {
  fs: FileSystem; // the default branch
  indicators: AskedIndicator[]; // { id, summary, unit, value, best, status, signals }
  records: HistoryEntry[];
}

interface DecisionAsk {
  subject: DecisionSubject; // { kind, number?, id? }
  version?: string;
  title: string;
  question: string;
  facts: string[];
}

interface DecisionResolution {
  topic: string;
  subject: DecisionSubject;
  version?: string;
  verb: string;
  argument?: string;
  reason?: string;
  by?: string; // absent when the default applied
  issue: number;
}

type DecisionWrite =
  | { kind: 'comment'; body: string } // on the decision issue
  | { kind: 'label'; add: string[]; remove?: string[] } // on the decision issue
  | { kind: 'issue'; key: string; title: string; body: string; labels?: string[] };
```

An asker is a dedicated part rather than a rule output, because a decision is not a finding: it has
no location, severity, or fix, it may come from files no rule reads, and its effect runs after
people answer, not while the check runs. It reads what `repo:decisions` already measured, so asking
adds no second check.

- **Ownership.** The registry rejects an asker whose topic is neither built in nor in its own
  plugin's `topics`, so a plugin never asks, or applies, another plugin's topic.
- **Asking.** `repo:decisions` calls every asker on the default branch after the breach asks, in
  load order. Each decision is `{ topic: asker.topic, subject, version }`, with the same id, one
  open decision per subject (any topic), at most one new decision issue per day, and `settled` and
  withdrawn handling as the built-in ones; an open decision the asker no longer returns is
  withdrawn. The body is rendered by code: the question, the facts as a list, the topic's options
  with their summaries, and the default with its deadline. An asker that throws fails the command
  with its id.
- **Effect.** When an option applies (a writer's answer, or the default when due), `apply` gets
  the resolution and returns writes or nothing. They are performed through the
  [writer](../structure/writes.md) as tolva, in the same batch after the resolution comment and
  before the issue closes, with `source.action` set to the asker's id; an `issue` write is
  fingerprinted by the asker id and `key`, so it is opened once. Nothing else is reachable: no
  push, merge, or pull request write. Without `apply`, the comment says the answer is recorded only.

### WorkType, TaskKind, Recipe

Work types, task kinds, and recipes are plugin entries like the ones above; their contract is in
[recipes](recipes.md). Producers, the measurements `tolva measure` runs or collects into a bundle,
are plugin entries too; their contract is in the [CI contract](ci-contract.md#producers).

## Plugins and built-ins

`Plugin` is `{ name, modules?, forges?, ci?, agents?, reviewers?, bots?, ecosystems?, reports?, notifiers?, events?, topics?, asks?, releaseRegistries?, workTypes?, taskKinds?, recipes?, producers? }`,
each an array of the contracts above; a plugin needs a non-empty name and at least one of them, so
existing module plugins keep working. How to write one per category, with examples that typecheck,
is the [plugin guide](../../guides/plugins.md). The contracts live in `@tolva/plugin`, which has no
dependencies. The host types an entry implements or hands back (the `Forge` and its values,
`Credential`, `RepoRef`, an `Agent`, a `ReviewOutcome` and its findings, a `Topic`, a `DecisionSubject`) are defined there
as types-only exports, which `@tolva/forge`, `@tolva/agents`, and `@tolva/core` import, and the
contracts default their type parameters to them. `@tolva/plugin/testing` publishes the test doubles
a plugin's tests need: `memoryFs`, `toolsOf`, `reportsOf`, `signalsOf`, `recordedTools`, and the
archive builders.

Built-ins are plugins. The cli builds one registry per command from the default set first, then
`plugins:` from the owner config, then from the repository's `.tolva/config.yml`, then the
repository's own `rules:`; the built-ins go through the same merge as any other plugin.

| Built-in plugin                        | Entries                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `@tolva/plugin-checks-*`               | one language-neutral module each, under `packages/plugins/checks/`       |
| `@tolva/plugin-forge-github`           | forge `github`                                                           |
| `@tolva/plugin-forge-gitlab`           | forge `gitlab`                                                           |
| `@tolva/plugin-forge-bitbucket`        | forge `bitbucket`                                                        |
| `@tolva/plugin-agents-claude`          | agent `claude`                                                           |
| `@tolva/plugin-agents-codex`           | agent `codex`                                                            |
| `@tolva/plugin-reviewers-coderabbit`   | reviewer `coderabbit`                                                    |
| `@tolva/plugin-reviewers-copilot`      | reviewer `copilot`                                                       |
| `@tolva/plugin-reviewers-greptile`     | reviewer `greptile`                                                      |
| `@tolva/plugin-bots-dependabot`        | update bot `dependabot`                                                  |
| `@tolva/plugin-bots-renovate`          | update bot `renovate`                                                    |
| `@tolva/plugin-reports-*`              | report formats `lcov`, `cobertura`, `junit`, `sarif`, `cyclonedx`        |
| `@tolva/plugin-notifiers-webhook`      | notifier `webhook`                                                       |
| `@tolva/plugin-notifiers-slack`        | notifier `slack`                                                         |
| `@tolva/plugin-notifiers-email`        | notifier `email` (SMTP over TLS or STARTTLS)                             |
| `@tolva/plugin-notifiers-desktop`      | notifier `desktop` (notify-send, osascript, PowerShell toast)            |
| `@tolva/plugin-ci-github-actions`      | CI `github-actions` (artifacts, failed logs); modules `actions` and `ci` |
| `@tolva/plugin-ci-circleci`            | CI `circleci` (artifacts); module `circleci`                             |
| `@tolva/plugin-ci-gitlab-ci`           | CI `gitlab-ci` (event, artifacts, failed logs)                           |
| `@tolva/plugin-ci-bitbucket-pipelines` | CI `bitbucket-pipelines` (event, artifacts)                              |
| `@tolva/plugin-ecosystems-*`           | one ecosystem each, under `packages/plugins/ecosystems/`                 |
| `@tolva/plugin-recipes-builtin`        | work types, task kinds, recipes ([recipes](recipes.md))                  |

Nothing outside `packages/plugins/` imports a plugin except the cli's built-in list in
`runtime/src/builtins/` (`no-restricted-imports` in `eslint.config.js`): concrete parts are
reached through the registry.

- **Collisions.** Two entries with one id in one category are an error naming both plugins, as for
  modules; there is no silent override.
- **Precedence.** Where several entries could answer (two forges match a remote, two CI providers
  detect), the first in load order wins: built-ins, then owner plugins, then repository plugins.
- **Owner registry.** What runs before a repository's base config is read, or spans repositories,
  loads the built-ins and owner plugins only: the forge that matches `origin`, `operate:app`, and
  the daemon, `repo:doctor`'s identity check, and the repository the `operate:*` views and
  `quality:check`'s measurements are recorded for. `stage:verify --ci` finds its pull request
  through the owner registry's CI providers, since the head's own plugins must not run.
- **Runtimes.** A plugin adds a runtime as `ecosystems: [{ id, runtimes: [spec] }]`. The single
  `runtime` module reads every registered spec.

## Trust

Every entry is code running with the caller's permissions, and the [module plugin](modules.md#trust)
rule applies unchanged: `improve`, `land`, and the daemon load plugins from the owner config and the
default branch's `.tolva/config.yml`, so only merged plugin code runs. Forge and bot entries return
normalized values and intents; every write still goes through the [writer](../structure/writes.md).

## Vendor strings stay at the boundary

Providers convert mergeability, gate states, check names, bot authors, rebase syntax, and event
payloads on the way in and out; stages, verdict rules, and the run log see only normalized values
and registry ids. `dirty`, `dependabot[bot]`, or `GITHUB_STEP_SUMMARY` outside a provider is a bug.
