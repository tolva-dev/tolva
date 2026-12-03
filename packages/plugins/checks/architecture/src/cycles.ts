import { signalOf, type Rule } from '@tolva/core';
import { moduleGraph, productGraph, type GraphCycle } from './graph.ts';

export const dependencyCycle: Rule = {
  id: 'architecture/dependency-cycle',
  summary:
    'Source files that import each other in a cycle at run time (modules.architecture.typeOnlyEdges: include counts imports needed only for type checking), measured by tolva-metrics',
  aspect: 'maintainability',
  severity: 'low',
  uses: [moduleGraph.id],
  brief:
    'Break this import cycle: move what the files share into a module they can both import, pass a dependency in instead of importing it, or merge files that are one concern. Keep behavior unchanged.',
  detect: (input) => (productGraph(input)?.cycles ?? []).map(cycleSignal),
};

/** One signal per cycle, fingerprinted by its sorted members. */
function cycleSignal(cycle: GraphCycle) {
  const first = cycle.members[0] ?? '';
  return signalOf(dependencyCycle, 'architecture', {
    target: { kind: 'file', id: first },
    location: { path: first, startLine: 1 },
    message: `${cycle.size} files import each other in a cycle: ${cycle.members.join(', ')}`,
    value: { id: cycle.id, size: cycle.size, members: cycle.members },
    key: cycle.members,
    fixable: 'agent',
  });
}
