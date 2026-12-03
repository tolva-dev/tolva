import type { AgentKind, AgentReport, AgentResults, Intent, IntentKind } from '@tolva/plugin';
import { agentCode, agentText } from '../outbound/agent-text.ts';

/**
 * Pure: the report as stages may show it. Every model-written text field is shaped by
 * `agentText` for its field (summary, titles, lines, paragraphs, suggestions); ids, statuses, and
 * the runner's fields stay as they are. The run log keeps the report as it came.
 */
export function renderReport<K extends AgentKind>(report: AgentReport<K>): AgentReport<K> {
  const result = (results[report.task.kind] as (value: unknown) => unknown)(report.result);
  return {
    ...report,
    summary: agentText(report.summary, 'summary'),
    result: result as AgentResults[K],
    changes: report.changes.map(pathWhy),
    blockers: report.blockers.map((each) => ({ ...each, detail: agentText(each.detail, 'line') })),
    intents: report.intents.map(renderIntent),
  };
}

type ResultRenderers = { [K in AgentKind]: (result: AgentResults[K]) => AgentResults[K] };
type Review = AgentResults['review'];

const results: ResultRenderers = {
  review: (result) => renderReview(result),
  'dependency-review': (result) => ({
    ...renderReview(result),
    upstream: { ...result.upstream, changes: agentText(result.upstream.changes, 'paragraph') },
  }),
  refute: (result) => ({ ...result, reason: agentText(result.reason, 'line') }),
  'draft-model': (result) => result,
  'fix-signals': (result) => result,
  'repair-tests': (result) => ({ cause: agentText(result.cause, 'paragraph') }),
  'reproduce-bug': (result) => ({
    tests: result.tests.map(({ path, name }) => ({ path, name: agentText(name, 'line') })),
    cause: agentText(result.cause, 'paragraph'),
  }),
  'resolve-conflicts': (result) => ({
    files: result.files.map((file) => ({ ...file, ...pathWhy(file) })),
  }),
  rank: (result) => ({
    ...result,
    reasons: result.reasons.map(({ id, reason }) => ({ id, reason: agentText(reason, 'line') })),
  }),
  'triage-idea': (result) => ({
    ...result,
    reproduction: result.reproduction === null ? null : agentText(result.reproduction, 'paragraph'),
    rationale: agentText(result.rationale, 'paragraph'),
  }),
  'build-round': (result) => renderBuildRound(result),
  // Written verbatim into a cases file the owner reviews in a pull request, never into a comment.
  'draft-claim-cases': (result) => result,
  // Code checks each line before writing it, commented out, into the config the owner reviews.
  'investigate-setup': (result) => result,
  // The evidence is compared with the recorded output, so it stays as written; code shapes it later.
  'judge-case': (result) => ({ ...result, reason: agentText(result.reason, 'line') }),
  'plan-spec': (result) => ({
    items: result.items.map((item) => ({
      ...item,
      title: agentText(item.title, 'title'),
      body: agentText(item.body, 'paragraph'),
      featureClaims: item.featureClaims.map(({ feature, claim }) => ({
        feature,
        claim: agentText(claim, 'line'),
      })),
    })),
  }),
  'classify-work': (result) => ({ ...result, reason: agentText(result.reason, 'line') }),
  // Shown in the report beside the owner's trade-off decision, as one line of evidence.
  'judge-tradeoff': (result) => ({ ...result, reason: agentText(result.reason, 'line') }),
  // Release notes: one line per pull request, which code links; the summary opens the notes.
  'draft-release-notes': (result) => ({
    summary: agentText(result.summary, 'paragraph'),
    lines: result.lines.map(({ pull, text }) => ({ pull, text: agentText(text, 'line') })),
  }),
  'implement-plan': (result) => ({
    claims: result.claims.map(({ feature, claim, evidence }) => ({
      feature,
      claim: agentText(claim, 'line'),
      evidence: agentText(evidence, 'line'),
    })),
  }),
};

function renderBuildRound(result: AgentResults['build-round']): AgentResults['build-round'] {
  const line = (text: string) => agentText(text, 'line');
  const paragraph = (text: string) => agentText(text, 'paragraph');
  const draft = result.specDraft;
  return {
    summary: paragraph(result.summary),
    questions: result.questions.map(({ id, text, options }) => ({
      id: line(id),
      text: line(text),
      options: options.map(line),
    })),
    specDraft: draft && {
      goal: paragraph(draft.goal),
      scope: paragraph(draft.scope),
      nonGoals: paragraph(draft.nonGoals),
      acceptanceClaims: draft.acceptanceClaims.map(({ feature, claim }) => ({
        feature,
        claim: line(claim),
      })),
    },
    decisionsRecorded: result.decisionsRecorded.map(line),
  };
}

function renderReview<T extends Review>(result: T): T {
  const risk = result.risk && { ...result.risk, riskiest: result.risk.riskiest.map(pathWhy) };
  return { ...result, risk, findings: result.findings.map(renderFinding) };
}

function renderFinding(finding: Review['findings'][number]): Review['findings'][number] {
  const { reproduction, suggestion } = finding;
  return {
    ...finding,
    path: agentText(finding.path, 'line'),
    title: agentText(finding.title, 'title'),
    reasoning: agentText(finding.reasoning, 'paragraph'),
    reproduction: reproduction === null ? null : agentText(reproduction, 'paragraph'),
    suggestion: suggestion === null ? null : agentCode(suggestion),
  };
}

function renderIntent(intent: Intent): Intent {
  return (intents[intent.kind] as (value: Intent) => Intent)(intent);
}

type IntentRenderers = {
  [K in IntentKind]: (intent: Extract<Intent, { kind: K }>) => Extract<Intent, { kind: K }>;
};

const intents: IntentRenderers = {
  comment: ({ body }) => ({ kind: 'comment', body: agentText(body, 'paragraph') }),
  suppress: (intent) => ({ ...intent, reason: agentText(intent.reason, 'line') }),
  decision: ({ question, options }) => ({
    kind: 'decision',
    question: agentText(question, 'line'),
    options: options.map((option) => agentText(option, 'line')),
  }),
  followup: ({ title, body }) => ({
    kind: 'followup',
    title: agentText(title, 'title'),
    body: agentText(body, 'paragraph'),
  }),
};

function pathWhy({ path, why }: { path: string; why: string }) {
  return { path: agentText(path, 'line'), why: agentText(why, 'line') };
}
