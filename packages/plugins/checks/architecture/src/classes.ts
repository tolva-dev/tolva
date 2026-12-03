import type { GraphClass } from './graph.ts';
import { graphValue } from './values.ts';

export const classCount = graphValue({
  id: 'classes/count',
  summary: 'Classes declared in non-test, non-generated sources (raw value)',
  unit: 'classes',
  kind: 'size',
  of: (graph) => graph.classes.length,
});

export const maxWmc = graphValue({
  id: 'classes/wmc-max',
  summary:
    'The highest weighted methods per class (WMC), cyclomatic complexity summed over its methods, of a non-test, non-generated class (raw value)',
  unit: 'cyclomatic',
  of: (graph) => highest(graph.classes, (each) => each.wmc),
});

export const maxLcom4 = graphValue({
  id: 'classes/lcom4-max',
  summary:
    'The most groups of methods that share no member (LCOM4) in one non-test, non-generated class (raw value)',
  unit: 'groups',
  of: (graph) => highest(graph.classes, (each) => each.lcom4),
});

export const maxDit = graphValue({
  id: 'classes/dit-max',
  summary: 'The deepest inheritance (DIT) of a non-test, non-generated class (raw value)',
  unit: 'depth',
  of: (graph) => highest(graph.classes, (each) => each.dit),
});

/** The largest value over the classes; 0 without classes. */
function highest(classes: readonly GraphClass[], of: (each: GraphClass) => number): number {
  return Math.max(0, ...classes.map(of));
}
