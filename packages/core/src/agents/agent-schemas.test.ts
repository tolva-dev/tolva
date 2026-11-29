import { agentKindNames, agentSchemas as shipped } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { agentReplySchema, agentReportSchema, agentSchemas, agentTaskSchema } from '../index.ts';

describe('agent contract JSON Schemas', () => {
  it.each(agentKindNames)('gives the model only its own fields for %s', (kind) => {
    const schema = agentReplySchema(kind) as { properties: object; required: string[] };
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(['status', 'summary', 'result', 'changes', 'blockers', 'intents']),
    );
    expect(schema.required).not.toContain('run');
    expect(schema.properties).not.toHaveProperty('run');
  });

  it.each(agentKindNames)('names the %s result version in its title', (kind) => {
    const schema = agentReportSchema(kind) as { properties: { result: { title: string } } };
    expect(schema.properties.result.title).toBe(`tolva.agent-result.${kind}/v1`);
  });

  it('requires the runner fields in a whole report', () => {
    expect(agentReportSchema('review')).toMatchObject({
      required: expect.arrayContaining(['schema', 'task', 'run']),
    });
  });

  it('exports the task schema', () => {
    expect(agentTaskSchema()).toHaveProperty('$schema');
  });

  it('ships the current schemas in @tolva/plugin; run pnpm generate:agent-schemas if not', () => {
    expect(shipped).toEqual(agentSchemas());
  });
});
