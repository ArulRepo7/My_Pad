import { decimalAmount, money, parseMoney, totals } from "./money";
import { Transaction } from "./models";
const tx = (
  amountMinor: string,
  type: "income" | "expense" = "expense",
  currency = "INR",
  deletedAt: string | null = null,
) => ({ amountMinor, type, currency, deletedAt }) as Transaction;
describe("decimal-safe finance", () => {
  test("adds fractional amounts exactly", () => {
    expect(
      totals(
        [tx(parseMoney("0.1", "INR")), tx(parseMoney("0.2", "INR"))],
        "INR",
      ).expense,
    ).toBe(30n);
  });
  test("preserves amounts larger than Number.MAX_SAFE_INTEGER", () => {
    const value = parseMoney("9999999999999999.99", "INR");
    expect(value).toBe("999999999999999999");
    expect(decimalAmount(value, "INR")).toBe("9999999999999999.99");
    expect(money(value, "INR")).toBe("₹9,999,999,999,999,999.99");
  });
  test.each(["-1", "0", "0.001", "1e3", "NaN", "1,000", "Infinity", ""])(
    "rejects invalid amount %s",
    (input) => {
      expect(() => parseMoney(input, "INR")).toThrow();
    },
  );
  test("respects zero-decimal currencies", () => {
    expect(parseMoney("100", "JPY")).toBe("100");
    expect(() => parseMoney("1.2", "JPY")).toThrow();
    expect(money("100", "JPY")).toBe("¥100");
  });
  test("separates currencies and excludes deleted transactions", () => {
    expect(
      totals(
        [
          tx("100"),
          tx("200", "income"),
          tx("900", "expense", "USD"),
          tx("500", "expense", "INR", "2026-01-01"),
        ],
        "INR",
      ),
    ).toEqual({ income: 200n, expense: 100n, net: 100n });
  });
});
