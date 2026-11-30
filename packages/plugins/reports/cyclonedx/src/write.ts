import type { SbomComponent } from '@tolva/plugin';

/** A CycloneDX JSON document of library components, as tolva writes the `tolva-sbom` artifact. */
export function writeCycloneDx(components: SbomComponent[]): string {
  const document = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { tools: { components: [{ type: 'application', name: 'tolva' }] } },
    components: components.map(componentOf),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

function componentOf({ name, version, purl, licenses }: SbomComponent) {
  return {
    type: 'library',
    ...(purl && { 'bom-ref': purl }),
    name,
    version,
    ...(purl && { purl }),
    licenses: licenses.map(licenseOf),
  };
}

/** An SPDX id as `license.id`, a compound as `expression`, anything else as `license.name`. */
function licenseOf(license: string) {
  if (/ (OR|AND|WITH) /.test(license)) return { expression: license };
  return /^[A-Za-z0-9.+-]+$/.test(license)
    ? { license: { id: license } }
    : { license: { name: license } };
}
