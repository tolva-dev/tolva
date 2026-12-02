require_relative 'price'

class Cart
  def total
    Price.new.amount
  end
end
