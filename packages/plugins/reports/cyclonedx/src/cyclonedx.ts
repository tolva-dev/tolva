import type { SbomComponent } from '@tolva/plugin';

interface CycloneDxComponent {
  name?: string;
  version?: string;
  purl?: string;
  licenses?: { license?: { id?: string; name?: string }; expression?: string }[] | null;
}

/** Library components of a CycloneDX JSON document; the scanned project itself has no purl. */
export function parseCycloneDx(text: string): SbomComponent[] {
  const components = (JSON.parse(text) as { components?: CycloneDxComponent[] }).components ?? [];
  return components
    .filter((component) => component.purl)
    .map((component) => ({
      name: component.name ?? '',
      version: component.version ?? '',
      purl: component.purl,
      licenses: (component.licenses ?? []).flatMap((entry) => {
        const license = entry.expression ?? entry.license?.id ?? entry.license?.name;
        return license ? [license] : [];
      }),
    }));
}
