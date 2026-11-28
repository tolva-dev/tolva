# Runtime methods

Methods that run the application and observe what it does. They catch what static methods cannot:
wrong behavior that still compiles, passes lint, and passes the tests someone happened to write.

| Method                     | What runs                                                     | Fails when                                      | Best for                                  |
| -------------------------- | ------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------- |
| Behavior verification      | Cases derived from the diff and spec, against the running app | A case does not meet its expected result        | Build, external changes                   |
| Differential testing       | The same inputs against base and head                         | Outputs differ where no difference was intended | Improve, refactoring, dependency updates  |
| Existing end-to-end suites | The repository's e2e tests                                    | Any failure                                     | Every change touching covered flows       |
| Visual comparison          | Screenshots of affected screens on base and head              | Unintended visual differences                   | UI changes, CSS and component updates     |
| Generated properties       | Property-based or fuzz tests written for changed functions    | A counterexample is found                       | Parsers, calculations, data transforms    |
| Smoke run                  | Start the app or CLI and exercise its entry points            | It fails to start or a basic command fails      | Dependency updates, configuration changes |
| Preview deploy             | Deploy head to a preview environment and health-check it      | Deploy or health checks fail                    | Infrastructure and deployment changes     |

## Behavior verification

1. Derive cases from the diff, plus the acceptance criteria for Build changes.
2. Start the application the way `.tolva/config.yml` describes.
3. Run each case and record commands, inputs, outputs, and screenshots where relevant.
4. Judge each case pass or fail against its expected result.

Steps 2 and 3 are scripts; an agent writes the cases and judges results that are not exact matches.
Cases and recordings are kept so a person can rerun any of them, and a later head can reuse the
cases that still apply.

## Differential testing

The strongest evidence for behavior-preserving changes: run base and head on the same inputs
(recorded requests, CLI invocations, fixture files, generated inputs) and compare outputs after
normalizing noise such as timestamps and ordering. Any unexplained difference fails an Improve
change and is filed as a Build idea.

## Environment

Runtime methods need a way to start the application, recorded by `tolva init`. Repositories
without one get a conformance signal, and runtime methods are skipped with that reason in the
report rather than silently.
