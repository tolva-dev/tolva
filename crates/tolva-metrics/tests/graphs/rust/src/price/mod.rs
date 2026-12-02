mod tax;

use self::tax::rate;
use crate::cart::Cart;

pub struct Price;

pub fn of(_cart: &Cart) -> u32 {
    rate()
}
