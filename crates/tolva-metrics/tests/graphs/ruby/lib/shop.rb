require 'json'
require_relative 'shop/cart'
require 'shop/price'

module Shop
  def self.run
    Cart.new.total
  end
end
