package com.shop;

import com.shop.cart.Cart;
import com.shop.price.*;
import static com.shop.price.Tax.rate;
import java.util.List;

public class App {
    public static void main(String[] args) {
        List.of(new Cart(), rate());
    }
}
