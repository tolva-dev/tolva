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

  it.each(agentKindNames)('keeps the %s reply within strict structured output', (kind) => {
    expect(looseNodes(agentReplySchema(kind))).toEqual([]);
  });

  it('exports the task schema', () => {
    expect(agentTaskSchema()).toHaveProperty('$schema');
  });

  it('ships the current schemas in @tolva/plugin; run pnpm generate:agent-schemas if not', () => {
    expect(shipped).toEqual(agentSchemas());
  });
});

type Node = Record<string, unknown>;

/** Object nodes strict structured output rejects: optional properties or open-ended keys. */
function looseNodes(node: unknown, at = '$'): string[] {
  if (typeof node !== 'object' || node === null) return [];
  const own = Object.entries(node as Node).flatMap(([key, child]) =>
    looseNodes(child, `${at}.${key}`),
  );
  return [...(isLoose(node as Node) ? [at] : []), ...own];
}

function isLoose(node: Node): boolean {
  if (node.type !== 'object') return false;
  const keys = Object.keys((node.properties as Node | undefined) ?? {});
  const required = (node.required as string[] | undefined) ?? [];
  const open = node.additionalProperties !== false || 'propertyNames' in node;
  return open || keys.some((key) => !required.includes(key));
}
