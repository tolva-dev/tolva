import {
  outputOf,
  toolLabel,
  type Module,
  type Provider,
  type Signal,
  type ToolRequirement,
  type ToolSource,
} from '@tolva/core';
import type { System } from '../cli/command.ts';

/** One tool source a command asked the system for, and the tools run through it. */
export interface ToolCall {
  root: string;
  revision: string | undefined;
  runs: string[];
}

/** A system whose tool sources print `stdout` and record where they were built and what ran. */
export function recordingTools(stdout = 'a.ts\n'): { system: System; calls: ToolCall[] } {
  const calls: ToolCall[] = [];
  const tools: System['tools'] = (_context, root, revision) => {
    const call: ToolCall = { root, revision, runs: [] };
    calls.push(call);
    return printing(stdout, call.runs);
  };
  return { calls, system: { nodeVersion: '26.8.2', commandExists: () => true, tools } };
}

function printing(stdout: string, runs: string[]): ToolSource {
  return {
    missing: async () => undefined,
    run: async (tool) => {
      runs.push(toolLabel(tool));
      return { exitCode: 0, stdout, files: new Map() };
    },
  };
}

export const toy: ToolRequirement = {
  name: 'toy',
  version: '1.2.3',
  launcher: 'binary',
  run: ['{root}'],
};

const lines: Provider<string[]> = {
  id: 'toy',
  run: async ({ tools }) => (await tools.run(toy)).stdout.split('\n').filter(Boolean),
};

/** A module that needs the `toy` tool: one low signal per line it prints. */
export const toyModule: Module = {
  id: 'toy',
  summary: 'Toy',
  appliesTo: () => true,
  requires: { tools: [toy] },
  providers: [lines],
  rules: [
    {
      id: 'toy/line',
      summary: 'Lines the toy printed',
      aspect: 'maintainability',
      severity: 'low',
      uses: ['toy'],
      detect: (input) => outputOf(input, lines).map(signalOf),
    },
  ],
};

function signalOf(line: string): Signal {
  return {
    rule: 'toy/line',
    module: 'toy',
    severity: 'low',
    target: { kind: 'file', id: line },
    location: null,
    message: line,
    value: {},
    fingerprint: line,
    fixable: 'none',
  };
}
