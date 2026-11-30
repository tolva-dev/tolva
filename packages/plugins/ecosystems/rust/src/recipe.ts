import { ciRun, ciStep, type CiRecipe } from '@tolva/plugin';
import { licenseListing } from './licenses.ts';

export const rustRecipe: CiRecipe = {
  id: 'rust',
  applies: async (facts) => facts.packageManagers.includes('cargo'),
  actions: ['taiki-e/install-action'],
  reports: async () => ({ lcov: 'reports/lcov.info', junit: 'reports/junit.xml' }),
  licenses: licenseListing,
  steps: async (_fs, _facts, pin) => [
    ...ciStep([
      `uses: ${pin('taiki-e/install-action')}`,
      'with:',
      '  tool: cargo-nextest,cargo-llvm-cov',
    ]),
    ...ciRun(
      'Add a nextest profile that writes JUnit',
      `mkdir -p .config reports && printf '\\n[profile.tolva.junit]\\npath = "junit.xml"\\n' >> .config/nextest.toml`,
    ),
    ...ciRun(
      'Test with JUnit and coverage',
      'cargo llvm-cov nextest --profile tolva --lcov --output-path reports/lcov.info',
    ),
    ...ciRun(
      'Collect JUnit',
      "find target -path '*nextest/tolva/junit.xml' -exec cp {} reports/junit.xml \\;",
    ),
  ],
};
