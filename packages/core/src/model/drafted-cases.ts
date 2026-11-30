import { claimCaseSchema, type ClaimCase } from './claim-cases.ts';

/** A case an agent drafted for a feature, before code checks it. */
export interface DraftedCase {
  feature: string;
  claim: string;
  run: string;
  exit: number | null;
  stdout: string | null;
  stderr: string | null;
}

export interface CheckedCases {
  cases: ClaimCase[];
  /** Each drafted case left out, with why. */
  rejected: string[];
}

/** The drafted cases of one feature that name one of its claims and run one plain local command. */
export function checkDraftedCases(
  feature: { id: string; claims: readonly string[] },
  drafted: readonly DraftedCase[],
): CheckedCases {
  const own = drafted.filter((draft) => draft.feature === feature.id);
  const checked = own.map((draft) => ({ draft, issue: draftIssue(feature.claims, draft) }));
  return {
    cases: checked.flatMap(({ draft, issue }) => (issue ? [] : [claimCaseOf(draft)])),
    rejected: checked.flatMap(({ draft, issue }) => (issue ? [`"${draft.run}": ${issue}`] : [])),
  };
}

/** Why a command is not one plain shell line that stays off the network, or undefined. */
export function plainCommandIssue(run: string): string | undefined {
  if (run.trim() === '') return 'empty';
  if (/[\r\n\0]/.test(run)) return 'not a single line';
  if (run.length > maxLength) return `longer than ${maxLength} characters`;
  if (run.includes('<<')) return 'a here-document';
  const refused = refusedPatterns.find(({ pattern }) => pattern.test(run));
  return refused?.issue;
}

const maxLength = 500;

const refusedPatterns = [
  { pattern: /\b[a-z][a-z0-9+.-]*:\/\//i, issue: 'names a URL' },
  { pattern: /\/dev\/(tcp|udp)\//, issue: 'opens a network socket' },
  {
    pattern: /(^|[\s;&|(`])(curl|wget|nc|ncat|netcat|ssh|scp|sftp|ftp|telnet|rsync)(\s|$)/,
    issue: 'runs a network client',
  },
  { pattern: /(^|[\s;&|(`])git\s+(clone|fetch|pull|push|ls-remote)\b/, issue: 'uses a remote' },
  { pattern: /(^|[\s;&|(`])sudo(\s|$)/, issue: 'runs as another user' },
];

function draftIssue(claims: readonly string[], draft: DraftedCase): string | undefined {
  if (!claims.includes(draft.claim)) return `names no claim of the feature: "${draft.claim}"`;
  return plainCommandIssue(draft.run);
}

function claimCaseOf({ claim, run, exit, stdout, stderr }: DraftedCase): ClaimCase {
  return claimCaseSchema.parse({
    claim,
    run: run.trim(),
    ...(exit !== null && exit !== 0 && { exit }),
    ...(stdout && { stdout }),
    ...(stderr && { stderr }),
  });
}
