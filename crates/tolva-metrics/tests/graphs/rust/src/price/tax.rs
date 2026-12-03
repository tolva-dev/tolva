use super::super::cart::{self, Cart};

pub fn rate() -> u32 {
    crate::total() + Vec::<u32>::new().len() as u32
}
