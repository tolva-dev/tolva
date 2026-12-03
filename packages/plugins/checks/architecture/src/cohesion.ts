import { signalOf, type Rule } from '@tolva/core';
import { moduleGraph, productGraph, type GraphClass } from './graph.ts';
import { maxLcom4Of } from './options.ts';

export const lowCohesion: Rule = {
  id: 'architecture/low-cohesion',
  summary:
    'Classes whose methods fall into more groups sharing no member (LCOM4) than modules.architecture.maxLcom4 allows; off unless it is set',
  aspect: 'maintainability',
  severity: 'low',
  uses: [moduleGraph.id],
  thresholds: [{ key: 'maxLcom4', default: 0 }],
  brief:
    'This class holds groups of methods that share no field or method. Split it along those groups into classes that each own their members, or move a group to the class whose data it uses. Keep behavior and the public API unchanged.',
  detect: (input) => {
    const max = maxLcom4Of(input.config);
    if (max === undefined) return [];
    return (productGraph(input)?.classes ?? [])
      .filter((each) => each.lcom4 > max)
      .toSorted((a, b) => b.lcom4 - a.lcom4)
      .map((each) => cohesionSignal(each, max));
  },
};

/** One signal per class, fingerprinted by its file and name. */
function cohesionSignal(each: GraphClass, max: number) {
  return signalOf(lowCohesion, 'architecture', {
    target: { kind: 'class', id: `${each.path}#${each.name}` },
    location: { path: each.path, startLine: each.line },
    message: `${each.name} has ${each.lcom4} groups of methods sharing no member, over ${max}`,
    value: { name: each.name, lcom4: each.lcom4, methods: each.methods, max },
    key: [each.path, each.name],
    fixable: 'agent',
  });
}
