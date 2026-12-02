import { lintRules as lintRulesOf } from '@tolva/plugin';
import { ruff } from './ruff.ts';
import { ruffIgnores } from './ruff-ignores.ts';

export { parseRuffJson, ruff, ruffTool } from './ruff.ts';

/** ruff joins the `lint` module as `lint/ruff`, reading the repository's ignores. */
export const lintRules = lintRulesOf({
  id: 'lint/ruff',
  summary: 'Python findings of ruff where CI publishes none, fixed with its safe fixes',
  brief:
    'Fix each ruff finding the way the ruff documentation for its rule describes, keeping what the code does. Do not add noqa comments or ignore the rule; when a finding is a false positive, leave it and say why in the pull request.',
  provider: ruff,
  ignoreFiles: [ruffIgnores],
});
