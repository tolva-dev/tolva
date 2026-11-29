const prefix = '<!-- tolva:improve ';
const suffix = ' -->';

export interface ImproveMarker {
  rule: string;
  fingerprints: string[];
}

export function improveMarker({ rule, fingerprints }: ImproveMarker): string {
  return `${prefix}rule=${rule} fingerprints=${fingerprints.join(',')}${suffix}`;
}

export function parseImproveMarker(body: string): ImproveMarker | undefined {
  const line = body.split('\n').find((each) => each.startsWith(prefix) && each.endsWith(suffix));
  if (!line) return undefined;
  const fields = new Map(
    line
      .slice(prefix.length, -suffix.length)
      .split(' ')
      .map((field) => [field.slice(0, field.indexOf('=')), field.slice(field.indexOf('=') + 1)]),
  );
  const rule = fields.get('rule');
  const fingerprints = (fields.get('fingerprints') ?? '').split(',').filter(Boolean);
  return rule ? { rule, fingerprints } : undefined;
}
