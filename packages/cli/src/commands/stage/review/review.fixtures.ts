interface ReplyFields {
  status?: 'done' | 'partial' | 'blocked' | 'declined';
  summary?: string;
  risk?: unknown;
  upstream?: { changes: string; touchesUsage: boolean };
  blockers?: { kind: string; detail: string }[];
}

/** A reviewer's reply in the agent-report shape; findings get null for the fields they leave out. */
export function reviewReply(findings: object[], fields: ReplyFields = {}): string {
  const { status = 'done', summary = '', risk = null, upstream, blockers = [] } = fields;
  return JSON.stringify({
    status,
    summary,
    result: { risk, findings: findings.map(withNulls), ...(upstream && { upstream }) },
    changes: [],
    blockers,
    intents: [],
  });
}

function withNulls(finding: object): object {
  return { line: null, reproduction: null, suggestion: null, ...finding };
}
