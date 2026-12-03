module Shop
  class Basket
    def initialize(owner, items = [])
      @owner = owner
    end

    def add(item, quantity: 1, gift:, **options, &block)
      @items << item
    end

    def self.build(*args)
      new(*args)
    end

    private

    def recount
      0
    end
  end
end

def checkout(basket)
  basket
end
