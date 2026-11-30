// An example tolva plugin: source files without an SPDX license header.
// Use it with `plugins: [./examples/tolva-plugin-license-header/index.ts]` in .tolva/config.yml,
// and narrow it with `modules: { license-header: { files: 'src/**' } }`.
import { matchesGlob } from 'node:path';
import {
  definePlugin,
  outputOf,
  signalOf,
  type Module,
  type Provider,
  type Rule,
} from '@tolva/plugin';

interface Header {
  path: string;
  hasHeader: boolean;
}

const sources = '**/*.{ts,js,py,go,rs,java,kt,rb}';

const headers: Provider<Header[]> = {
  id: 'license-header-files',
  async run({ fs }) {
    const paths = await fs.glob(sources);
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({
      path,
      hasHeader: (texts[index] ?? '')
        .split('\n')
        .slice(0, 5)
        .some((line) => line.includes('SPDX-License-Identifier:')),
    }));
  },
};

const missingHeader: Rule = {
  id: 'license-header/missing',
  summary: 'Source files without an SPDX-License-Identifier header',
  aspect: 'compatibility',
  severity: 'low',
  uses: [headers.id],
  brief:
    'Add the SPDX-License-Identifier line for the repository license as the first comment of each file.',
  detect: (input) => {
    const files = (input.config as { files?: string } | undefined)?.files ?? sources;
    return outputOf(input, headers)
      .filter((file) => !file.hasHeader && matchesGlob(file.path, files))
      .map((file) =>
        signalOf(missingHeader, 'license-header', {
          target: { kind: 'file', id: file.path },
          location: { path: file.path, startLine: 1 },
          message: 'No SPDX-License-Identifier header',
          key: [file.path],
          fixable: 'agent',
        }),
      );
  },
};

const licenseHeader: Module = {
  id: 'license-header',
  summary: 'SPDX license headers in source files',
  appliesTo: () => true,
  providers: [headers],
  rules: [missingHeader],
};

export default definePlugin({ name: 'tolva-plugin-license-header', modules: [licenseHeader] });
