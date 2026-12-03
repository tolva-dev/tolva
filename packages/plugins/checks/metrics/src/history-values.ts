import { historyValueRule } from '@tolva/plugin';

export const churnFiles = historyValueRule({
  id: 'metrics/churn-files',
  summary: 'Non-test, non-generated files changed in the last 180 days of history (raw value)',
  unit: 'files',
  kind: 'size',
  of: (history) => history.files.length,
});

export const hotspotTopScore = historyValueRule({
  id: 'metrics/hotspot-top-score',
  summary:
    'The score (0–100) of the hottest non-test, non-generated file: complexity × churn over the last 180 days (raw value)',
  unit: 'score',
  of: (history) => history.hotspots[0]?.score,
});
