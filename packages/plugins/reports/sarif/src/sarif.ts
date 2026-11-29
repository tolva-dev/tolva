import type { Severity, ToolFinding } from '@tolva/plugin';

interface SarifRule {
  id?: string;
  defaultConfiguration?: { level?: string };
  properties?: { 'security-severity'?: string; tags?: string[] };
}

interface SarifResult {
  ruleId?: string;
  rule?: { id?: string };
  level?: string;
  message?: { text?: string };
  locations?: {
    physicalLocation?: { artifactLocation?: { uri?: string }; region?: { startLine?: number } };
  }[];
  partialFingerprints?: Record<string, string>;
}

interface SarifRun {
  tool?: { driver?: { name?: string; rules?: SarifRule[] } };
  results?: SarifResult[];
}

const levels: Record<string, Severity> = {
  error: 'high',
  warning: 'medium',
  note: 'low',
  none: 'low',
};

/** Results of every run except tolva's own, which tolva already reports. */
export function parseSarif(text: string): ToolFinding[] {
  const runs = (JSON.parse(text) as { runs?: SarifRun[] }).runs ?? [];
  return runs.filter((run) => run.tool?.driver?.name !== 'tolva').flatMap(findingsOf);
}

function findingsOf(run: SarifRun): ToolFinding[] {
  const tool = run.tool?.driver?.name ?? 'unknown';
  const rules = new Map((run.tool?.driver?.rules ?? []).map((rule) => [rule.id, rule]));
  return (run.results ?? []).map((result) => {
    const ruleId = result.ruleId ?? result.rule?.id ?? 'unknown';
    const rule = rules.get(ruleId);
    const location = result.locations?.[0]?.physicalLocation;
    const score = Number(rule?.properties?.['security-severity']);
    return {
      tool,
      ruleId,
      security: !Number.isNaN(score) || (rule?.properties?.tags ?? []).includes('security'),
      severity: Number.isNaN(score)
        ? (levels[result.level ?? rule?.defaultConfiguration?.level ?? 'warning'] ?? 'medium')
        : scoreSeverity(score),
      message: (result.message?.text ?? ruleId).split('\n')[0] ?? ruleId,
      uri: location?.artifactLocation?.uri?.replace(/^file:\/\//, ''),
      line: location?.region?.startLine,
      stableKey: Object.values(result.partialFingerprints ?? {})[0],
    };
  });
}

function scoreSeverity(score: number): Severity {
  return score >= 7 ? 'high' : score >= 4 ? 'medium' : 'low';
}
