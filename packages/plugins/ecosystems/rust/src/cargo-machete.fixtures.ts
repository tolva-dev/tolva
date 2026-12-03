/**
 * `cargo-machete --json {root}` output recorded from cargo-machete 0.10.1 over a two-crate
 * workspace, with checkout paths made relative as the tool runner does.
 */
export const macheteOutput =
  '{"crates":[{"package_name":"core","manifest_path":"crates/core/Cargo.toml","unused":["regex"],"ignored_used":[]},{"package_name":"app","manifest_path":"crates/app/Cargo.toml","unused":["chrono","log","serde","tokio"],"ignored_used":[]}]}\n';

/** The output recorded over a crate whose dependencies are all used (exit code 0). */
export const cleanMacheteOutput = '{}\n';

/** The manifests cargo-machete read for `macheteOutput`. */
export const recordedCargoManifests = {
  'crates/app/Cargo.toml': `[package]
name = "app"
version = "0.1.0"
edition = "2021"

[dependencies]
anyhow = "1"
log = "0.4" # logging
serde = { workspace = true }
tokio = { version = "1", features = [
    "rt",
    "macros",
] }
core-lib = { path = "../core", package = "core" }

[dependencies.chrono]
version = "0.4"
default-features = false

[dev-dependencies]
tempfile = "3"

[build-dependencies]
cc = "1"
`,
  'crates/core/Cargo.toml': `[package]
name = "core"
version = "0.1.0"
edition = "2021"

[dependencies]
regex = "1"

[target.'cfg(unix)'.dependencies]
libc = "0.2"
`,
};
