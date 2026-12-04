/**
 * Package.resolved (format 2) of realm/SwiftLint at a272b909774cbeec37f71d31295ff2b718f8ecbd,
 * trimmed to two pins; `base` is the same file with SourceKitten one release back.
 */
export const swiftLintResolved = {
  head: `{
  "pins" : [
    {
      "identity" : "sourcekitten",
      "kind" : "remoteSourceControl",
      "location" : "https://github.com/jpsim/SourceKitten.git",
      "state" : {
        "revision" : "1cde6e9fb78e64f9b9d38c4992cac4f071d7eb63",
        "version" : "0.39.0"
      }
    },
    {
      "identity" : "swift-argument-parser",
      "kind" : "remoteSourceControl",
      "location" : "https://github.com/apple/swift-argument-parser.git",
      "state" : {
        "revision" : "6a52f3251125d74daf04fcbd5e6f08a75d074382",
        "version" : "1.8.2"
      }
    }
  ],
  "version" : 2
}
`,
};

export const swiftLintBase = swiftLintResolved.head
  .replace('1cde6e9fb78e64f9b9d38c4992cac4f071d7eb63', '0000000000000000000000000000000000000000')
  .replace('"0.39.0"', '"0.38.0"');
