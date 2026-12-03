package bank;

public class Account {
    public Account(String owner) {}

    public long balance() {
        return 0;
    }

    protected void deposit(long amount, String... memos) {}

    private void audit() {}

    void packaged(int a, int b) {}

    public static Account open(String owner, java.util.List<String> tags) {
        return new Account(owner);
    }

    public interface Listener {
        default void changed(Account account) {}
    }
}
