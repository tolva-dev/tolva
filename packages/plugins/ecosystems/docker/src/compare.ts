import { treeDiff } from '@tolva/plugin';
import type { ImageFacts } from './registry.ts';

const sourceLabel = 'org.opencontainers.image.source';

/** A diff of the two images' configs as text: created date, platform, runtime settings, labels. */
export function imageDiff(before: ImageFacts, after: ImageFacts): string {
  const file = (facts: ImageFacts) => new TextEncoder().encode(`${describe(facts).join('\n')}\n`);
  const path = `image config (${after.platform})`;
  return treeDiff(new Map([[path, file(before)]]), new Map([[path, file(after)]]));
}

/** What a reviewer reads first: the created dates, the layer count and size change, the source. */
export function imageNotes(before: ImageFacts, after: ImageFacts): string[] {
  const created = after.config.created ? [`created ${after.config.created}`] : [];
  const source = after.labels[sourceLabel] ? [`source: ${after.labels[sourceLabel]}`] : [];
  return [...created, layerNote(before, after), ...platformNotes(before, after), ...source];
}

function describe({ platform, platforms, config, labels, layers }: ImageFacts): string[] {
  const settings = config.config ?? {};
  return [
    `platform: ${platform}`,
    ...(platforms.length > 0 ? [`platforms: ${platforms.join(', ')}`] : []),
    `created: ${config.created ?? 'unknown'}`,
    `user: ${settings.User || '(root)'}`,
    `entrypoint: ${JSON.stringify(settings.Entrypoint ?? null)}`,
    `cmd: ${JSON.stringify(settings.Cmd ?? null)}`,
    `workdir: ${settings.WorkingDir || '/'}`,
    ...(settings.Env ?? []).map((entry) => `env: ${entry}`),
    ...Object.keys(settings.ExposedPorts ?? {}).map((port) => `expose: ${port}`),
    ...Object.entries(labels).map(([key, value]) => `label ${key}: ${value}`),
    `layers: ${layers.count} (${mib(layers.size)})`,
  ];
}

function layerNote({ layers: from }: ImageFacts, { layers: to }: ImageFacts): string {
  const size = `${mib(from.size)} → ${mib(to.size)} (${signed(to.size - from.size, mib)})`;
  return `layers ${from.count} → ${to.count}, compressed size ${size}`;
}

function platformNotes(before: ImageFacts, after: ImageFacts): string[] {
  if (before.platforms.length === 0 || after.platforms.length === 0) return [];
  const dropped = before.platforms.filter((platform) => !after.platforms.includes(platform));
  const added = after.platforms.filter((platform) => !before.platforms.includes(platform));
  return [
    ...(dropped.length > 0 ? [`platforms dropped: ${dropped.join(', ')}`] : []),
    ...(added.length > 0 ? [`platforms added: ${added.join(', ')}`] : []),
  ];
}

function mib(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

function signed(value: number, format: (value: number) => string = String): string {
  return `${value < 0 ? '-' : '+'}${format(Math.abs(value))}`;
}
