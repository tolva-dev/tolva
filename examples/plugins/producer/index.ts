// A producer: a repository-side benchmark run whose hyperfine JSON `tolva measure` collects into
// the measurement bundle as `tolva-bench`. The CI template runs its steps in the measure job; the
// bundle carries the report to verify and record.
import { definePlugin, type Producer } from '@tolva/plugin';

const report = 'reports/bench.json';

export const benchProducer: Producer = {
  id: 'hyperfine-bench',
  summary: 'Command timings from hyperfine',
  side: 'repository',
  artifact: { name: 'tolva-bench', format: 'hyperfine JSON' },
  reports: async ({ fs }) => ((await fs.read('bench.sh')) === undefined ? [] : [report]),
  steps: async () => [
    '      - name: Benchmark',
    `        run: mkdir -p reports && hyperfine --export-json ${report} ./bench.sh`,
  ],
};

export default definePlugin({ name: 'tolva-plugin-hyperfine', producers: [benchProducer] });
