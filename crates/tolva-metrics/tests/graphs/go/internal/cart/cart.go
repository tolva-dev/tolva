package cart

import "example.com/shop/internal/price"

func Total() int {
	return price.Amount() + price.Tax()
}
