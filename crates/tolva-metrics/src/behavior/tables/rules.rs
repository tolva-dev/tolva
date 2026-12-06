//! The shape of one language's entry-point rules.

/// One language's query and frameworks.
pub struct Rules {
    pub query: &'static str,
    /// Per family, the modules (`commander`, `github.com/spf13/cobra`) and the framework each is.
    pub families: &'static [(&'static str, &'static [(&'static str, &'static str)])],
    /// Frameworks whose long flags take one dash (Go's `flag`: `-name`).
    pub single_dash: &'static [&'static str],
}
