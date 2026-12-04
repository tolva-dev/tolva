pub struct Ledger {
    entries: Vec<i64>,
}

impl Ledger {
    pub fn new() -> Self {
        Ledger { entries: Vec::new() }
    }

    pub fn post(&mut self, amount: i64, memo: Option<&str>) -> Result<(), String> {
        let check = |x: i64| x > 0;
        Ok(())
    }

    pub(crate) fn audit(&self) -> usize {
        self.entries.len()
    }

    fn private(&self) {}
}

pub trait Report {
    fn render(&self, width: usize) -> String {
        String::new()
    }
}

pub fn balance(ledger: &Ledger, #[allow(unused)] at: u64) -> i64 {
    0
}

pub mod tax {
    pub fn rate(region: &str) -> f64 {
        0.0
    }
}

mod util;
pub use util::helper;
pub use util::{helper as assist, self};
pub use util::*;
pub mod tax_tables;
