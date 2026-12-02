import type { Hotspot } from '@tolva/core';
import type { Candidate } from './select.ts';

/**
 * Each candidate with the score of the hottest file its signals are in, when any is a hotspot:
 * a tie-breaker between candidates Improve scores alike, never a reason to pick one.
 */
export function withHotspots(candidates: Candidate[], hotspots: readonly Hotspot[]): Candidate[] {
  const scores = new Map(hotspots.map((hotspot) => [hotspot.path, hotspot.score]));
  return candidates.map((candidate) => {
    const hottest = Math.max(0, ...candidate.signals.map(scoreIn(scores)));
    return hottest > 0 ? { ...candidate, hotspot: hottest } : candidate;
  });
}

function scoreIn(scores: ReadonlyMap<string, number>) {
  return (signal: Candidate['signals'][number]): number =>
    (signal.location && scores.get(signal.location.path)) ?? 0;
}
