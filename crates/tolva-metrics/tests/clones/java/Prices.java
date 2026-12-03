import java.util.List;

public class Prices {
    public static double discounted(List<Double> prices, double rate) {
        double total = 0;
        for (double price : prices) {
            if (price <= 0) {
                continue;
            }
            total += price * (1 - rate);
        }
        return Math.round(total * 100) / 100.0;
    }
}
