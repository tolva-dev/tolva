import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { AppSetup, RegisteredApp } from '@tolva/core';
import { Document, parseDocument } from 'yaml';

export interface Saved {
  privateKeyPath: string;
  configPath: string;
}

/** Writes the private key beside the owner config, readable only by its owner, and points the config at it. */
export async function saveApp(
  forge: { id: string; setup: AppSetup },
  app: RegisteredApp,
  configPath: string,
): Promise<Saved> {
  const privateKeyPath = keyPath(configPath, app.slug);
  await mkdir(dirname(configPath), { recursive: true, mode: 0o700 });
  await writeFile(privateKeyPath, app.privateKey, { mode: 0o600 });
  await chmod(privateKeyPath, 0o600);
  const settings = forge.setup.settings({ id: app.id, privateKeyPath });
  await writeFile(configPath, withSection(await existing(configPath), forge.id, settings));
  return { privateKeyPath, configPath };
}

export function keyPath(configPath: string, slug: string): string {
  return join(dirname(configPath), `${slug}.private-key.pem`);
}

/** The owner config with one forge's settings replaced, keeping the rest and its comments. */
export function withSection(source: string, id: string, settings: Record<string, unknown>) {
  const document = source.trim() ? parseDocument(source) : new Document({});
  Object.entries(settings).forEach(([key, value]) => document.setIn([id, key], value));
  return document.toString();
}

async function existing(path: string): Promise<string> {
  return readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
}
