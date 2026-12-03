import { toolLabel, type ToolRequirement } from '@tolva/core';
import { embedsVersion, type EmbeddedChecksums } from '../../../runtime/tools/checksums.ts';
import type { Check } from './index.ts';

/**
 * What the packages of each tool with prebuilt builds are checked against: the SHA-256 embedded at
 * release, or in a development build the one each package declares, before the PATH and the
 * WebAssembly build are tried.
 */
export function checksumChecks(
  tools: readonly ToolRequirement[],
  checksums: EmbeddedChecksums,
): Check[] {
  return tools
    .filter((tool) => tool.prebuilt !== undefined)
    .map((tool) => ({ id: 'prebuilt', status: 'ok' as const, detail: detailOf(tool, checksums) }));
}

function detailOf(tool: ToolRequirement, checksums: EmbeddedChecksums): string {
  const packages = `${toolLabel(tool)} packages`;
  if (embedsVersion(checksums, tool.version))
    return `${packages} are checked against the SHA-256 embedded at release`;
  return `${packages}: no checksums embedded (development build); each is checked against the SHA-256 it declares, then the PATH and the WebAssembly build are tried`;
}
