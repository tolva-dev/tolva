# Release

Release turns merged changes into a released version. When enough has accumulated, tolva prepares a
release candidate as a pull request, Verify judges it more strictly than a pull request (against
the last release, not the previous commit), the owner approves it once, and tolva tags it and
publishes the forge release. Packages are published by the repository's own CI on the tag, so tolva
never holds a registry token.

```
merged changes ──► due? ──► candidate ──► strict Verify ──► release decision ──► Land merges ──► tag + forge release ──► CI publishes
  (default branch)  (code)   (pull request)  (vs last tag)    (/tolva accept)                     (writer)                (on the tag)
```

Release is the `release` [work type](../work/recipes.md#built-in-work-types) with its own recipe:
code does every step but the prose of the notes, which one bounded `draft-release-notes` call
writes. The command is `stage:release`; the daemon's `release` loop proposes it.

## Trigger

Deterministic, from the base branch's `release:` policy. Without `release:` on the default branch
the daemon never proposes a release; `stage:release` run by hand proposes one whenever something
was merged since the last release tag.

```yaml
# .tolva/config.yml on the default branch
release:
  changes: 10 # changes merged since the last release tag
  lines: 800 # changed lines of product code (not tests, not documentation) since the tag
  days: 30 # days since the last release tag
  features: true # a feature went from goal to invariant (default on)
  security: true # a merged security fix releases at once (default on)
  breaking: [api/breaking-change] # finding kinds on a merged pull request that make it major (default)
  tagPrefix: v # the tag is the prefix and the version, as v1.2.0 (default `v`)
  changelog: CHANGELOG.md # the changelog the candidate writes (default)
```

| Threshold  | Read from                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------- |
| `changes`  | First-parent commits on the default branch since the last tag matching `<tagPrefix><digit>`     |
| `lines`    | `git diff --numstat` since the tag, without test files (the ecosystems' patterns) and documents |
| `days`     | The tag's commit date; a repository never released counts as due                                |
| `features` | Features `goal` at the tag and `invariant` at the head (all their claims hold)                  |
| `security` | A commit since the tag whose conventional type or scope is `security`, or that names a CVE      |

Any threshold met makes a release due. Nothing is due while nothing was merged since the tag, while
a gate on the default branch head failed (the branch is red), or while a candidate is open. A merged
candidate whose tag does not exist yet is release work too, so the loop proposes the item that tags
it. The loop's item is a repository `release` item, also proposed when a merge moved the default
branch ([scope](../structure/scheduler.md#triggers)).

## Candidate

`stage:release` builds the candidate from the default branch head, all by code:

1. **Version.** The bump is the highest the changes call for: `major` for a breaking commit (`!` or
   a `BREAKING CHANGE:` footer) or a merged pull request with a finding of a `release.breaking`
   kind (by default `api/breaking-change`, a breaking change to the exported API Verify found on
   it: [API](verify/static.md#api); `breaking: []` turns it off). Only the findings of the last head
   Verify judged on a pull request (the head that merged) count, so a breaking change an earlier
   head had and a later head fixed does not make the release major; `minor` for a `feat` commit or a direct dependency the manifests moved a major version
   (read with the ecosystems' dependency update readers); `patch` otherwise. Commit messages and the
   merged pull requests' titles both count. Before 1.0.0 a breaking change moves the minor version.
   The first release takes the version the manifests declare, else 0.1.0. The owner overrides it
   with `stage:release --version <x.y.z>`.
2. **Notes.** Code collects the merged pull requests whose merge commit is one of the changes since
   the tag, and sorts them into breaking changes, features, fixes, and other changes by their
   conventional title and the breaking findings. One bounded `draft-release-notes` call (the
   `release` work type's settings pick its agent, guidance, and budget) writes a summary and a line
   per pull request; code keeps a line only for a pull request it collected, links every line to
   its pull request, and falls back to the title. The pull requests' text is task data in the user
   prompt only. Without an agent or budget the notes list the titles.
3. **Manifests.** Every ecosystem's `release.bump` writes the version into the root manifests that
   declare one (`package.json`, `Cargo.toml`), changing only the version text.
4. **Changelog.** The notes go first in the changelog under `## <version> (<date>)`.
5. **Pull request.** One commit on `tolva/release/next`, pushed and opened through the writer with
   the work-type marker (`release`) and the release marker (the version and the last tag), and a
   body that says the version, why, the notes, and how it goes out. One candidate is open at a
   time; while it is open, `stage:release` does nothing.

The candidate is recorded as `release/candidate` on its pull request.

## Strict verification

The candidate goes through Verify like every pull request. Its branch makes it `build` origin, and
its markers, read only on tolva's release branch, make it the `release` work type and a release
candidate. The branch counts only in the repository itself: a fork's `tolva/release/next` is a
person's pull request, never a candidate, never the open candidate that keeps `stage:release`
idle, and never a merged candidate to tag ([change](../overview/concepts.md#change)). So for the
real candidate `stage:verify` also:

- **Compares with the last release.** The head is measured against the tag's commit instead of the
  merge base: indicators, the trade-off, claim cases, smoke and differential checks all judge the
  release as a whole. The diff budget and patch coverage stay on the candidate's own diff. When
  the tag the marker names cannot be fetched or resolved, Verify falls back to the merge base but
  says so: the report reads `compared with the merge base: the last release tag … could not be
resolved`, and a `release/tag-missing` finding, `decide` by default, asks the owner whether to
  release on that comparison.
- **Smoke tests the built package.** Every ecosystem's `release.pack` that applies packs the
  package at the head, installs the archive into an empty directory without running its scripts,
  and loads it (npm: `npm pack` or `pnpm pack`, `npm install --ignore-scripts`, `import()` of the
  package). It runs where pull request code may run (under `--ci`, or with `runtime.local`), with
  no shell and no forge credentials; a failure is a `release/pack-failed` finding, `block` by
  default.
- **Compares the public API with the last release.** The [API diff](verify/static.md#api) runs
  against the tag like the rest, so it covers the whole release. A breaking change to the public
  API blocks the candidate (`high`) unless its version already makes a breaking bump over the tag
  (a new major, or a new minor before 1.0.0), as when the owner overrides the version with
  `--version` below what the changes call for; with the bump it needs a decision like any other.
  Internal changes never block. The report says how many breaking changes, internal changes, and
  additions the release has since the tag.
- **Asks for the release.** A `release/approval` finding, `decide` by default and fingerprinted by
  the version, is always raised, so a candidate never lands without the owner.

The release checks are recorded as `release/verified` beside the verdict, and the report says the
version, the tag it is compared with, and the package smoke under the head.

## Approval

The `release` [decision](../interfaces/decisions.md#topics) is asked on the candidate in place of
the verdict question, once per head. The owner approves with `/tolva accept` (or the Web UI, which
posts as the person); `/tolva reject` fails the head. Comments tolva wrote never count, so tolva
never approves its own release. The answer settles the verdict too, and Land merges the candidate
like any verified pull request, through the merge train.

## Release

On its next run after the merge, `stage:release` finds the merged candidate (its marker on tolva's
release branch, its merge commit on the default branch) whose tag is missing, and makes one
`release` write: the forge tags the merge commit `<tagPrefix><version>` and publishes the release
with that version's notes from the merged changelog. A tag that already has a release is left as
it is. The write is stopped by the hold like every write that changes history, and recorded as
`release/published`.

Publishing packages is the repository's CI, triggered by the tag, with trusted publishing (OIDC)
where the registry offers it, so tolva holds no registry credential.

## After release

Watching the default branch and issues for regressions, an install-from-registry smoke, and a
yank or rollback (always a decision, never automatic) are not built yet.

## Not built yet

- Publish dry-runs per ecosystem, an ecosystem's own compatibility check where it offers one
  (beyond the engine's API diff), vulnerability, license, and SBOM gates on the candidate, and required upgrade notes for a
  breaking change.
- `repo:init` proposing the tag-triggered publish workflow per ecosystem.
- Refreshing an open candidate when more changes merge, and manifests below the root (workspace
  packages).
- Install-from-registry smoke after publishing, and regression watch.
