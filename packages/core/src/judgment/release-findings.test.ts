import { describe, expect, it } from 'vitest';
import { judge } from './verdicts.ts';
import { releaseFindings } from './release-findings.ts';

const context = { context: { origin: 'build', areas: [] }, head: 'h' };

describe('releaseFindings', () => {
  it('asks the owner to approve every candidate', () => {
    const findings = releaseFindings({ version: '1.2.0', since: 'v1.1.0', pack: [] });
    expect(judge(findings, context).verdict).toBe('needs-decision');
    expect(findings[0]?.message).toBe("Release 1.2.0 (since v1.1.0) needs the owner's approval");
  });

  it('blocks a candidate whose package does not install and load', () => {
    const pack = [
      { id: 'npm', status: 'fail' as const, reason: 'Cannot find module' },
      { id: 'other', status: 'skipped' as const },
    ];
    const findings = releaseFindings({ version: '1.2.0', pack });
    expect(findings.map((finding) => finding.kind)).toEqual([
      'release/approval',
      'release/pack-failed',
    ]);
    expect(judge(findings, context).verdict).toBe('fail');
  });

  it('has none outside a release candidate', () => {
    expect(releaseFindings(undefined)).toEqual([]);
  });
});
