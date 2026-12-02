package main

import (
	"fmt"

	"example.com/shop/internal/cart"
	"github.com/acme/log"
)

func main() {
	fmt.Println(cart.Total())
	log.Info()
}
