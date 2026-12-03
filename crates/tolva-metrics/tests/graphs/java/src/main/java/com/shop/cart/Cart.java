package com.shop.cart;

import com.shop.price.Price;

public class Cart {
    public int total() {
        return new Price().amount();
    }

    public static class Item {}
}
