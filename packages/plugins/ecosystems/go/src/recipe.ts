import { ciRun, ciStep, type CiRecipe } from '@tolva/plugin';
import { licenseListing } from './licenses.ts';

export const goRecipe: CiRecipe = {
  id: 'go',
  applies: async (facts) => facts.packageManagers.includes('gomod'),
  actions: ['actions/setup-go'],
  reports: async () => ({ lcov: 'reports/lcov.info', junit: 'reports/junit.xml' }),
  licenses: licenseListing,
  runtime: () => ({ name: 'go', setup: [] }),
  steps: async (_fs, _facts, pin) => [
    ...ciStep([`uses: ${pin('actions/setup-go')}`, 'with:', '  go-version-file: go.mod']),
    ...ciRun(
      'Test with JUnit and coverage',
      'mkdir -p reports && go run gotest.tools/gotestsum@latest --junitfile reports/junit.xml -- -coverprofile=reports/cover.out ./...',
    ),
    ...ciRun(
      'Convert coverage to lcov',
      'go run github.com/jandelgado/gcov2lcov@latest -infile reports/cover.out -outfile reports/lcov.info',
    ),
  ],
};
