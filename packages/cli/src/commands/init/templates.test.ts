import { parsePurpose } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { purposeTemplate } from './templates.ts';
import { workflowTemplate } from './workflow.ts';

describe('purposeTemplate', () => {
  it('produces a purpose without issues and a placeholder summary without a README', () => {
    const purpose = parsePurpose(purposeTemplate(undefined));
    expect(purpose.issues).toEqual([]);
    expect(purpose.summary).toContain('What this repository is for');
    expect(Object.values(purpose.weights).every((weight) => weight === 'normal')).toBe(true);
  });
});

describe('workflowTemplate', () => {
  it('pins actions and runs check on pull requests and record on the default branch', () => {
    const workflow = workflowTemplate('trunk');
    expect(workflow).toContain('branches: [trunk]');
    expect(workflow).toMatch(/actions\/checkout@[0-9a-f]{40}/);
    expect(workflow).toContain('quality:check --diff "origin/$GITHUB_BASE_REF" --fail-on new');
    expect(workflow).toContain('quality:record');
  });
});
