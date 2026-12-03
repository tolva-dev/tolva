//! Winnowing (Schleimer, Wilkerson, Aiken 2003): a rolling hash over every `k` consecutive tokens,
//! of which each run of `w` consecutive hashes keeps its minimum. Any run of `k + w - 1` tokens two
//! files share then shares one kept hash, so matching kept hashes finds every such run.

use std::collections::VecDeque;

const BASE: u64 = 0x0000_0100_0000_01b3;

/// The k-gram size and window for runs of at least `min_tokens` tokens: half each.
pub fn sizes(min_tokens: usize) -> (usize, usize) {
    let k = min_tokens.div_ceil(2).max(1);
    (k, min_tokens.saturating_sub(k) + 1)
}

/// The kept `(hash, position)` fingerprints of `tokens`, positions ascending.
pub fn fingerprints(tokens: &[u64], k: usize, w: usize) -> Vec<(u64, usize)> {
    let hashes = kgram_hashes(tokens, k);
    let mut kept: Vec<(u64, usize)> = Vec::new();
    let mut window: VecDeque<usize> = VecDeque::new();
    for (position, hash) in hashes.iter().enumerate() {
        while window.back().is_some_and(|last| hashes[*last] >= *hash) {
            window.pop_back();
        }
        window.push_back(position);
        if window.front().is_some_and(|first| first + w <= position) {
            window.pop_front();
        }
        let minimum = window[0];
        if position + 1 >= w && kept.last().is_none_or(|(_, last)| *last != minimum) {
            kept.push((hashes[minimum], minimum));
        }
    }
    kept
}

/// The mixed hash of every `k` consecutive tokens, by position of the first.
fn kgram_hashes(tokens: &[u64], k: usize) -> Vec<u64> {
    if tokens.len() < k {
        return Vec::new();
    }
    let top = (1..k).fold(1u64, |power, _| power.wrapping_mul(BASE));
    let first = tokens[..k]
        .iter()
        .fold(0u64, |hash, token| roll_in(hash, *token));
    let rolled = (k..tokens.len()).scan(first, |hash, end| {
        *hash = roll_in(
            hash.wrapping_sub(tokens[end - k].wrapping_mul(top)),
            tokens[end],
        );
        Some(*hash)
    });
    std::iter::once(first).chain(rolled).map(mix).collect()
}

fn roll_in(hash: u64, token: u64) -> u64 {
    hash.wrapping_mul(BASE).wrapping_add(token)
}

/// splitmix64's finalizer, so that the minimum of a window is spread evenly over positions.
fn mix(hash: u64) -> u64 {
    let hash = (hash ^ (hash >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    let hash = (hash ^ (hash >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    hash ^ (hash >> 31)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_window_keeps_one_of_its_hashes() {
        let tokens: Vec<u64> = (0..200).map(|n| n * 7 % 13).collect();
        let (k, w) = sizes(10);
        let kept: Vec<usize> = fingerprints(&tokens, k, w).iter().map(|f| f.1).collect();
        let windows = tokens.len() - k + 1 - w + 1;
        assert!((0..windows).all(|start| kept.iter().any(|p| (start..start + w).contains(p))));
    }

    #[test]
    fn shared_runs_share_a_fingerprint() {
        let shared: Vec<u64> = (100..125).collect();
        let a: Vec<u64> = (0..40).chain(shared.clone()).collect();
        let b: Vec<u64> = (500..503).chain(shared).chain(900..950).collect();
        let (k, w) = sizes(25);
        let hashes = |tokens: &[u64]| fingerprints(tokens, k, w).into_iter().map(|f| f.0);
        let from_a: Vec<u64> = hashes(&a).collect();
        assert!(hashes(&b).any(|hash| from_a.contains(&hash)));
    }

    #[test]
    fn short_inputs_have_no_fingerprints() {
        assert_eq!(fingerprints(&[1, 2, 3], 4, 2), vec![]);
    }
}
