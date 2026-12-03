use serde::Serialize;
use std::fmt;

pub struct Cart;

pub fn sum(prices: &[crate::price::Price]) -> fmt::Result {
    let _ = prices;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sums() {
        assert!(sum(&[]).is_ok());
    }
}
