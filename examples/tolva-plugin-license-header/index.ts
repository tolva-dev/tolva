// An example tolva plugin: source files without an SPDX license header.
// Use it with `plugins: [./examples/tolva-plugin-license-header/index.ts]` in .tolva/config.yml,
// and set the header with `modules: { license-header: { files: 'src/**/*.ts' } }`.
import type { Module, Plugin, Provider, Rule, Signal } from '@tolva/plugin';

interface Header {
  path: string;
  hasHeader: boolean;
}

const defaultFiles = '**/*.{ts,js,py,go,rs,java,kt,rb}';

const headers: Provider<Header[]> = {
  id: 'license-header-files',
  async run({ fs }) {
    const paths = await fs.glob(defaultFiles);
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
    const files = (input.config as { files?: string } | undefined)?.files;
    const scoped = (input.outputs.get(headers.id) as Header[]).filter(
      (file) => !files || matches(file.path, files),
    );
    return scoped.filter((file) => !file.hasHeader).map((file) => toSignal(file.path));
  },
};

function toSignal(path: string): Signal {
  return {
    rule: missingHeader.id,
    module: 'license-header',
    severity: missingHeader.severity,
    target: { kind: 'file', id: path },
    location: { path, startLine: 1 },
    message: 'No SPDX-License-Identifier header',
    value: {},
    fingerprint: `license-header:${path}`,
    fixable: 'agent',
  };
}

/** A prefix match is enough for an example; real plugins can use node:path's matchesGlob. */
function matches(path: string, pattern: string): boolean {
  return path.startsWith(pattern.split('*')[0] ?? '');
}

const licenseHeader: Module = {
  id: 'license-header',
  summary: 'SPDX license headers in source files',
  appliesTo: () => true,
  providers: [headers],
  rules: [missingHeader],
};

const plugin: Plugin = { name: 'tolva-plugin-license-header', modules: [licenseHeader] };

export default plugin;
