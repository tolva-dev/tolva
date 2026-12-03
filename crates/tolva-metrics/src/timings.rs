//! Per-phase durations for `--timings`: how long each phase of a run took, written to stderr as
//! JSON so the report on stdout keeps its schema.
//!
//! Phases that run once per file are summed over every file and thread, so on several cores they
//! add up to more than the run's wall time; phases that run once per report are wall time.

use serde::Serialize;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Instant;

/// One phase of a run.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Phase {
    Discover,
    Read,
    Parse,
    Lines,
    Functions,
    Smells,
    Assertions,
    Tokens,
    Groups,
    Imports,
    Resolve,
    History,
    Report,
    Serialize,
}

/// The phases' names, indexed by [`Phase`] as `usize`.
const NAMES: [&str; 14] = [
    "discover",
    "read",
    "parse",
    "lines",
    "functions",
    "smells",
    "assertions",
    "tokens",
    "groups",
    "imports",
    "resolve",
    "history",
    "report",
    "serialize",
];

static ENABLED: AtomicBool = AtomicBool::new(false);
static NANOS: [AtomicU64; NAMES.len()] = [const { AtomicU64::new(0) }; NAMES.len()];
static CALLS: [AtomicU64; NAMES.len()] = [const { AtomicU64::new(0) }; NAMES.len()];

/// Starts recording; until then [`time`] only runs its closure.
pub fn enable() {
    ENABLED.store(true, Ordering::Relaxed);
}

/// Runs `work`, adding its duration to `phase` while recording.
pub fn time<T>(phase: Phase, work: impl FnOnce() -> T) -> T {
    if !ENABLED.load(Ordering::Relaxed) {
        return work();
    }
    let start = Instant::now();
    let result = work();
    let nanos = u64::try_from(start.elapsed().as_nanos()).unwrap_or(u64::MAX);
    NANOS[phase as usize].fetch_add(nanos, Ordering::Relaxed);
    CALLS[phase as usize].fetch_add(1, Ordering::Relaxed);
    result
}

/// The recorded phases, in milliseconds, with the run's wall time since `start`.
#[derive(Debug, Serialize)]
pub struct Timings {
    pub total_ms: f64,
    pub phases: BTreeMap<&'static str, PhaseTiming>,
}

#[derive(Debug, Serialize)]
pub struct PhaseTiming {
    pub ms: f64,
    pub calls: u64,
}

/// What was recorded so far; phases that never ran are left out.
pub fn snapshot(start: Instant) -> Timings {
    let phases = NAMES
        .iter()
        .enumerate()
        .map(|(index, name)| (*name, phase_timing(index)))
        .filter(|(_, timing)| timing.calls > 0)
        .collect();
    Timings {
        total_ms: millis(u64::try_from(start.elapsed().as_nanos()).unwrap_or(u64::MAX)),
        phases,
    }
}

fn phase_timing(index: usize) -> PhaseTiming {
    PhaseTiming {
        ms: millis(NANOS[index].load(Ordering::Relaxed)),
        calls: CALLS[index].load(Ordering::Relaxed),
    }
}

#[allow(clippy::cast_precision_loss)]
fn millis(nanos: u64) -> f64 {
    (nanos as f64 / 1_000.0).round() / 1_000.0
}
