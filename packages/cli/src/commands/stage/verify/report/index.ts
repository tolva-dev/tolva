import { answers } from './answers.ts';
import { apiSection } from './api.ts';
import { ciSection } from './ci.ts';
import { coverageSection } from './coverage.ts';
import { differentialSection } from './differential.ts';
import { featureSection } from './features.ts';
import { filesSection } from './files.ts';
import { attention, information } from './findings.ts';
import { footer } from './footer.ts';
import { headline } from './headline.ts';
import { indicatorSection } from './indicators.ts';
import { packageSection } from './packages.ts';
import type { ReportInput, Section } from './input.ts';
import { fitted } from '../../../../runtime/report/limit.ts';
import { details } from '../../../../runtime/report/markdown.ts';
import { recipeSection } from './recipe.ts';
import { runtimeSection } from './runtime.ts';
import { signalSection } from './signals.ts';
import { smokeSection } from './smoke.ts';
import { tradeoffSection } from './tradeoff.ts';
import { transitionSection } from './transition.ts';

export type { ReportInput } from './input.ts';

const checks = [
  ciSection,
  indicatorSection,
  packageSection,
  signalSection,
  transitionSection,
  tradeoffSection,
  apiSection,
  featureSection,
  runtimeSection,
  smokeSection,
  differentialSection,
  coverageSection,
  recipeSection,
];

/**
 * The verify comment: what needs a person first, then each check collapsed, the changed files, and
 * which tolva and policy judged the head. Fits the forge's comment limit by leaving out sections.
 */
export function verifyReport(input: ReportInput): string {
  const required = [...headline(input), ...attention(input), ...answers(input), '### Checks', ''];
  const sections = [
    ...checks.map((section) => section(input)),
    information(input),
    filesSection(input),
  ].filter((section): section is Section => section !== undefined);
  return fitted(required, sections.map(details), footer(input), input.forge);
}
