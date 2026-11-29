import { reportArtifacts, type Provider, type TestCase } from '@tolva/core';

export const junit: Provider<TestCase[]> = {
  id: 'junit-tests',
  run: ({ reports }) => reports.read(reportArtifacts.tests),
};
