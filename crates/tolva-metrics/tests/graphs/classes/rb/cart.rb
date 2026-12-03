class Cart < ActiveRecord::Base
  def initialize
    @items = []
  end

  def total
    @items.sum + tax
  end

  def tax
    0
  end

  def self.build
    new
  end
end
