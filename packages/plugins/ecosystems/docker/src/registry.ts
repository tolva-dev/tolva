import { fetchJson, type UpstreamTools } from '@tolva/plugin';
import type { Repository } from './image.ts';
import { platformName, type Descriptor, type ImageConfig, type Manifest } from './manifest.ts';

/** What the registry says about one platform's image of a version. */
export interface ImageFacts {
  platform: string;
  /** Every platform the version's index lists, empty for a single-platform image. */
  platforms: string[];
  config: ImageConfig;
  /** The manifests' annotations, then the config's labels. */
  labels: Record<string, string>;
  layers: { count: number; size: number };
}

type Fetch = Pick<UpstreamTools, 'fetch'>;

const accept = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');

/** The headers registry requests send: an anonymous pull token when the registry hands one out. */
export async function registryHeaders(
  tools: Fetch,
  { tokenUrl }: Repository,
): Promise<Record<string, string>> {
  if (!tokenUrl) return { accept };
  const { token } = await fetchJson<{ token: string }>(tools, tokenUrl);
  return { accept, authorization: `Bearer ${token}` };
}

/**
 * Reads a version's image through the registry HTTP API: its manifest (the linux/amd64 entry of an
 * index, else the first real platform), and its config blob. Nothing is pulled or run.
 */
export async function imageFacts(
  tools: Fetch,
  { registry, path }: Repository,
  headers: Record<string, string>,
  ref: string,
): Promise<ImageFacts> {
  const get = <T>(kind: string, id: string) =>
    fetchJson<T>(tools, `https://${registry}/v2/${path}/${kind}/${id}`, headers);
  const top = await get<Manifest>('manifests', ref);
  const entries = (top.manifests ?? []).filter(isImage);
  const chosen = preferred(entries);
  const image = chosen ? await get<Manifest>('manifests', chosen.digest) : top;
  if (!image.config) throw new Error(`no image manifest for ${ref}`);
  const config = await get<ImageConfig>('blobs', image.config.digest);
  return {
    platform: platformName(config),
    platforms: entries.map((entry) => platformName(entry.platform)),
    config,
    labels: { ...top.annotations, ...image.annotations, ...config.config?.Labels },
    layers: layerTotals(image.layers ?? []),
  };
}

function isImage({ platform }: Descriptor): boolean {
  return !!platform && platform.os !== 'unknown' && platform.architecture !== 'unknown';
}

function preferred(entries: Descriptor[]): Descriptor | undefined {
  const amd64 = entries.find(({ platform }) => platformName(platform) === 'linux/amd64');
  return amd64 ?? entries[0];
}

function layerTotals(layers: Descriptor[]): ImageFacts['layers'] {
  return { count: layers.length, size: layers.reduce((sum, layer) => sum + (layer.size ?? 0), 0) };
}
