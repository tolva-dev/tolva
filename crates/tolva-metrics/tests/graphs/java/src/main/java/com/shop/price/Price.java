package com.shop.price;

import com.shop.cart.Cart.Item;

public class Price {
    public int amount() {
        return new Item().hashCode() + Tax.rate();
    }
}
