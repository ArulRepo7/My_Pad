package app.mypad.shared;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Currency;
import java.util.Objects;
public record Money(BigDecimal amount, String currency) {
    public Money {
        Objects.requireNonNull(amount, "amount");
        int scale = Currency.getInstance(currency).getDefaultFractionDigits();
        if (scale < 0) throw new IllegalArgumentException("Unsupported currency");
        amount = amount.setScale(scale, RoundingMode.UNNECESSARY);
    }
    public Money add(Money other) {
        if (!currency.equals(other.currency)) throw new IllegalArgumentException("Currency mismatch");
        return new Money(amount.add(other.amount), currency);
    }
}
