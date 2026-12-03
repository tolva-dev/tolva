package sample;

import java.util.List;

/** Sample class for the golden tests. */
public class Sample {
    private final List<String> items;

    public Sample(List<String> items) {
        this.items = items;
    }

    // Picks a label for a score.
    public String grade(int score, boolean curve) {
        if (score > 90) {
            return "A";
        } else if (score > 80) {
            return "B";
        } else {
            return curve ? "C" : "D";
        }
    }

    public int count(String prefix) {
        int found = 0;
        for (String item : items) {
            if (item != null && item.startsWith(prefix)) {
                found++;
            }
        }
        return found;
    }

    public String kind(int code) {
        switch (code) {
            case 1:
                return "one";
            case 2:
            case 3:
                return "few";
            default:
                return "many";
        }
    }

    public String read(String path) {
        try {
            while (path.isEmpty() || path.startsWith(" ")) {
                path = path.trim();
            }
            return path;
        } catch (IllegalStateException e) {
            return null;
        }
    }
}
