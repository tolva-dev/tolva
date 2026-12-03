# Sample module for the golden tests.

module Sample
  # Picks a label for a score.
  def self.grade(score, curve)
    if score > 90
      'A'
    elsif score > 80
      'B'
    else
      curve ? 'C' : 'D'
    end
  end

  class Store
    def initialize(items)
      @items = items
    end

    def find(key)
      @items.each do |name, value|
        return value if name == key && value
      end
      nil
    end

    def kind(code)
      case code
      when 1 then 'one'
      when 2, 3 then 'few'
      else 'many'
      end
    end

    def read(path)
      until path.empty? || path.start_with?('x')
        path = path[1..]
      end
      path
    rescue IOError
      nil
    end
  end
end
