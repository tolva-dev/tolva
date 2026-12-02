import { lintRules as lintRulesOf } from '@tolva/plugin';
import { golangciLint } from './golangci-lint.ts';

export { failureOf, golangciLint, golangciLintTool, parseGolangciJson } from './golangci-lint.ts';

/** golangci-lint joins the `lint` module as `lint/golangci-lint`, without the repository's config. */
export const lintRules = lintRulesOf({
  id: 'lint/golangci-lint',
  summary:
    'Go findings of golangci-lint’s default linters where CI publishes none, fixed with their suggested fix',
  brief:
    'Fix each golangci-lint finding the way its linter’s documentation describes, keeping what the code does: handle an unchecked error rather than discarding it. Do not add nolint comments; when a finding is a false positive, leave it and say why in the pull request.',
  provider: golangciLint,
});
