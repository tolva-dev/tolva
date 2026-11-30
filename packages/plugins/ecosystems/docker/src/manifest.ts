/** An image config blob, as far as the review reads it. */
export interface ImageConfig {
  created?: string;
  os?: string;
  architecture?: string;
  variant?: string;
  config?: {
    User?: string;
    Env?: string[];
    Entrypoint?: string[] | null;
    Cmd?: string[] | null;
    WorkingDir?: string;
    ExposedPorts?: Record<string, unknown>;
    Labels?: Record<string, string> | null;
  };
}

/** An image index or an image manifest (OCI or Docker v2). */
export interface Manifest {
  manifests?: Descriptor[];
  config?: Descriptor;
  layers?: Descriptor[];
  annotations?: Record<string, string>;
}

export interface Descriptor {
  digest: string;
  size?: number;
  platform?: Platform;
}

export interface Platform {
  os: string;
  architecture: string;
  variant?: string;
}

/** `os/architecture[/variant]`. */
export function platformName(platform: Partial<Platform> = {}): string {
  const { os = 'unknown', architecture = 'unknown', variant } = platform;
  return [os, architecture, ...(variant ? [variant] : [])].join('/');
}
