package shapes;

public class Square extends Shape {
    int side() {
        if (this.size > 0) {
            return size;
        }
        return 0;
    }
}
