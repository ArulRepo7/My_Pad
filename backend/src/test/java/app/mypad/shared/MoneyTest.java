package app.mypad.shared;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class MoneyTest {
    @Test void addsExactly() { assertEquals(new BigDecimal("0.30"), new Money(new BigDecimal("0.10"), "INR").add(new Money(new BigDecimal("0.20"), "INR")).amount()); }
    @Test void rejectsExcessPrecision() { assertThrows(ArithmeticException.class, () -> new Money(new BigDecimal("0.001"), "INR")); }
    @Test void refusesImplicitCurrencyConversion() { assertThrows(IllegalArgumentException.class, () -> new Money(BigDecimal.ONE, "INR").add(new Money(BigDecimal.ONE, "USD"))); }
}
