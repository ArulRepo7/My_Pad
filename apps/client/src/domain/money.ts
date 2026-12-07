import { Currency, precisions, Transaction } from "./models";

// Decimal strings cross storage/API boundaries. BigInt performs every monetary calculation.
export function parseMoney(input: string, currency: Currency): string {
  const precision = precisions[currency];
  const pattern = precision
    ? new RegExp(`^\\d+(?:\\.\\d{1,${precision}})?$`)
    : /^\d+$/;
  if (!pattern.test(input.trim()))
    throw new Error(
      `Enter a positive amount with up to ${precision} decimal places.`,
    );
  const [whole = "0", fraction = ""] = input.trim().split(".");
  const minor =
    BigInt(whole) * 10n ** BigInt(precision) +
    BigInt(fraction.padEnd(precision, "0") || "0");
  if (minor <= 0n || minor > 999999999999999999n)
    throw new Error("Amount must be positive and within the supported range.");
  return minor.toString();
}
export function decimalAmount(minor: string, currency: Currency): string {
  const p = precisions[currency],
    value = BigInt(minor),
    sign = value < 0 ? "-" : "",
    abs = value < 0 ? -value : value;
  const digits = abs.toString().padStart(p + 1, "0");
  return sign + (p ? `${digits.slice(0, -p)}.${digits.slice(-p)}` : digits);
}
export function money(minor: string | bigint, currency: Currency): string {
  const text = decimalAmount(minor.toString(), currency);
  const [whole = "0", fraction] = text.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${{ INR: "₹", USD: "$", EUR: "€", JPY: "¥" }[currency]}${grouped}${fraction === undefined ? "" : "." + fraction}`;
}
export function totals(rows: Transaction[], currency: Currency) {
  let income = 0n,
    expense = 0n;
  for (const row of rows)
    if (!row.deletedAt && row.currency === currency) {
      if (row.type === "income") income += BigInt(row.amountMinor);
      else expense += BigInt(row.amountMinor);
    }
  return { income, expense, net: income - expense };
}
