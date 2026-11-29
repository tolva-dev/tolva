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
  it('gates pull requests with the tolva action and pinned checkout', () => {
    const workflow = workflowTemplate();
    expect(workflow).toMatch(/actions\/checkout@[0-9a-f]{40}/);
    expect(workflow).toContain('fetch-depth: 0');
    expect(workflow).toContain('- uses: tolva-dev/tolva@v0');
    expect(workflow).toContain('statuses: write');
  });
});
