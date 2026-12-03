import { rawValueRule } from '@tolva/plugin';

export const codeLines = rawValueRule({
  id: 'metrics/code-lines',
  summary:
    'Lines of code in non-test, non-generated sources, without comments and blanks (raw value)',
  unit: 'lines',
  kind: 'size',
  of: (files) => files.reduce((total, file) => total + file.code, 0),
});

export const fileCount = rawValueRule({
  id: 'metrics/files',
  summary: 'Non-test, non-generated source files the metrics engine measures (raw value)',
  unit: 'files',
  kind: 'size',
  of: (files) => files.length,
});
