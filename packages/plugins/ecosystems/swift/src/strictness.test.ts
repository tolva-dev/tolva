import { describe, expect, it } from 'vitest';
import { providerOutput } from '@tolva/plugin/testing';
import { swiftConcurrency } from './strictness.ts';

const off = [
  {
    path: 'Package.swift',
    setting: 'strict-concurrency',
    message: 'complete concurrency checking is off',
  },
];

describe('swift strict concurrency', () => {
  it.each([
    ['tools 6', '// swift-tools-version:6.0\nlet package = Package()', []],
    ['tools 6, Swift 5 mode', '// swift-tools-version: 6.0\nswiftLanguageModes: [.v5]', off],
    ['tools 6, both modes', '// swift-tools-version: 6.1\nswiftLanguageModes: [.v5, .v6]', []],
    ['tools 6, a Swift 5 target', '// swift-tools-version:6.0\n.swiftLanguageMode(.v5)', off],
    ['tools 5.9', '// swift-tools-version:5.9\nlet package = Package()', off],
    [
      'tools 5.10, upcoming feature',
      '// swift-tools-version:5.10\n.enableUpcomingFeature("StrictConcurrency")',
      [],
    ],
    [
      'tools 5.9, targeted',
      '// swift-tools-version:5.9\n.enableExperimentalFeature("StrictConcurrency=targeted")',
      off,
    ],
    [
      'tools 5.9, flag',
      '// swift-tools-version:5.9\n.unsafeFlags(["-strict-concurrency=complete"])',
      [],
    ],
    ['no tools version', 'let package = Package()', []],
  ])('%s', async (_, manifest, expected) => {
    expect(await providerOutput(swiftConcurrency, { 'Package.swift': manifest })).toEqual(expected);
  });
});
