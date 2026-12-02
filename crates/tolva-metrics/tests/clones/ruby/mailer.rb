class Mailer
  def body(people)
    # Same lines as the greeting.
    people
      .reject { |person| person[:name].nil? || person[:name].empty? }
      .map { |person| "Hello, #{person[:name].capitalize} from #{person[:city]}!" }
      .uniq
      .sort
      .join("\n")
  end

  def subject = "Hello"
end
