//! Repository handles for parallel workers.

/// Bytes of decoded objects each thread keeps, so deltas against recent blobs resolve once.
const OBJECT_CACHE: usize = 64 * 1024 * 1024;

/// The repository for one worker thread, caching the objects it decodes.
pub fn thread_local(shared: &gix::ThreadSafeRepository) -> gix::Repository {
    let mut repo = shared.to_thread_local();
    repo.object_cache_size_if_unset(OBJECT_CACHE);
    repo
}
