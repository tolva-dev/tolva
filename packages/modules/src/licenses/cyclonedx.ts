export interface Component {
  name: string;
  version: string;
  purl: string | undefined;
  /** SPDX ids or expressions; empty when the SBOM does not say. */
  licenses: string[];
}

interface CycloneDxComponent {
  name?: string;
  version?: string;
  purl?: string;
  licenses?: { license?: { id?: string; name?: string }; expression?: string }[] | null;
}

/** Library components of a CycloneDX JSON document; the scanned project itself has no purl. */
export function parseCycloneDx(text: string): Component[] {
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
