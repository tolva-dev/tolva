class OrdersTest < Minitest::Test
  def test_loads
    assert_equal [], load("a")
  end

  def test_skipped
    skip
    assert true
  end

  def test_sleeps
    sleep 0.5
    load("b")
  end
end
