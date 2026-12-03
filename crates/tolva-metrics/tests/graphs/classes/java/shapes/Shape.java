package shapes;

public abstract class Shape {
    protected int size;

    int area() {
        return size * size;
    }

    int grow() {
        size++;
        return area();
    }

    String label() {
        return "shape";
    }
}
