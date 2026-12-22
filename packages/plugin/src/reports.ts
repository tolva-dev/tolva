import type { BenchmarkResult } from './bench.ts';
import type { Severity } from './contract.ts';

/** The CI contract's artifact names; report formats normalize into the shape each one names. */
export const reportArtifacts = {
  coverage: 'tolva-coverage',
  tests: 'tolva-tests',
  findings: 'tolva-findings',
  sbom: 'tolva-sbom',
  bench: 'tolva-bench',
} as const;

export type ReportArtifact = (typeof reportArtifacts)[keyof typeof reportArtifacts];

/** Line coverage of one file; `path` is as the report wrote it. */
export interface FileCoverage {
  path: string;
  found: number;
  hit: number;
  uncovered: number[];
  covered: number[];
}

/** The coverage of one file from its hit counts by line; lines with no hits are uncovered. */
export function lineCoverage(path: string, lines: Map<number, number>): FileCoverage {
  const entries = [...lines.entries()].toSorted(([a], [b]) => a - b);
  const covered = entries.filter(([, hits]) => hits > 0).map(([line]) => line);
  const uncovered = entries.filter(([, hits]) => hits === 0).map(([line]) => line);
  return { path, found: entries.length, hit: covered.length, uncovered, covered };
}

export interface TestCase {
  name: string;
  classname: string;
  file: string | undefined;
  seconds: number;
  failed: boolean;
  /** The runner retried it and it passed (Surefire and pytest-rerunfailures flaky elements). */
  retried: boolean;
}

/** One result of a static analysis tool other than tolva. */
export interface ToolFinding {
  tool: string;
  ruleId: string;
  security: boolean;
  severity: Severity;
  message: string;
  uri: string | undefined;
  line: number | undefined;
  stableKey: string | undefined;
}

/** A library the project depends on, from a software bill of materials. */
export interface SbomComponent {
  name: string;
  version: string;
  purl: string | undefined;
  /** SPDX ids or expressions; empty when the SBOM does not say. */
  licenses: string[];
}

/** The normalized record each CI contract artifact parses into. */
export interface ReportShapes {
  'tolva-coverage': FileCoverage;
  'tolva-tests': TestCase;
  'tolva-findings': ToolFinding;
  'tolva-sbom': SbomComponent;
  'tolva-bench': BenchmarkResult;
}

/** Parsed CI contract artifacts: every file of the artifact a registered format reads, merged. */
export interface ReportSource {
  read<Artifact extends ReportArtifact>(artifact: Artifact): Promise<ReportShapes[Artifact][]>;
}

/**
 * Whether CI already reports the tool: a finding in the `tolva-findings` SARIF whose tool name
 * contains `tool`, ignoring case. A local tool that is a fallback for CI runs only when it does not.
 */
export async function reportedInCi(reports: ReportSource, tool: string): Promise<boolean> {
  const findings = await reports.read(reportArtifacts.findings);
  return findings.some((finding) => finding.tool.toLowerCase().includes(tool.toLowerCase()));
}

export function testId(test: Pick<TestCase, 'classname' | 'name'>): string {
  return `${test.classname} > ${test.name}`;
}

export function failedTestIds(tests: readonly TestCase[]): string[] {
  return tests.filter((test) => test.failed).map(testId);
}

/** The JSON value of a report, or undefined when it is not JSON; for `sniff`. */
export function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
