# Build

Build turns human intent into a pull request. It is the only stage allowed to change behavior on
purpose, so a person always decides what gets built.

## Inputs

- An issue labeled for tolva by the owner.
- An idea issue the owner asks tolva to research or split into issues.
- A proposal tolva filed, after the owner accepts it.

## Steps

| Step | Kind | Output |
| --- | --- | --- |
| Triage | Deterministic | Reject issues without acceptance, a done condition, or a target repository |
| Clarify | Agent | Questions to the owner when the approach is ambiguous; nothing is built until answered |
| Split | Agent | Smaller issues when one issue spans repositories or more than one reviewable change |
| Implement | Agent | A pull request on a fresh branch, with tests for the new behavior |
| Self-check | Deterministic | `tolva check` on the changed files; failures go back to Implement |
| Hand off | Deterministic | The pull request enters Land with origin `build` |

## Outputs

A pull request whose body states the issue it implements, what changed, and how it was verified.

## Policy defaults

- Trust level L0 for merging: Land verifies and fixes, but the owner merges.
- One open Build pull request per issue.

## What Build does not do

- Pick work on its own. Proposals are filed as issues and wait.
- Land its own changes. Revisions after review happen in Land.
