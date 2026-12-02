class Greeter
  def greet(people)
    people
      .reject { |person| person[:name].nil? || person[:name].empty? }
      .map { |person| "Hello, #{person[:name].capitalize} from #{person[:city]}!" }
      .uniq
      .sort
      .join("\n")
  end
end
