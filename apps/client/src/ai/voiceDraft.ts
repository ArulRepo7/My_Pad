import { Currency, dateSchema, localDate } from "../domain/models";
import { parseMoney } from "../domain/money";

export type VoiceIntent = "note" | "task" | "expense" | "income";
export interface VoiceDraft {
  kind: "note" | "task" | "transaction";
  draft: {
    title: string;
    body: string;
    date: string;
    amount?: string;
    currency?: Currency;
    type?: "expense" | "income";
  };
  warnings: string[];
}

const number = "(\\d+(?:,\\d{3})*(?:\\.\\d+)?)";

/** Create a reviewable draft only. Never creates a saved record or rounds money. */
export function makeVoiceDraft(
  transcript: string,
  intent: VoiceIntent,
  preferredCurrency: Currency,
  today = localDate(),
): VoiceDraft {
  const body = transcript.trim();
  if (!body) throw new Error("Record or enter some text first.");
  const warnings: string[] = [];
  let title = body.split(/\r?\n/)[0]!.trim().slice(0, 200);
  let date = today;
  const dates = body.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (dates.length === 1) {
    const parsed = dateSchema.safeParse(dates[0]);
    date = parsed.success ? parsed.data : "";
    if (!parsed.success)
      warnings.push("The spoken date is invalid. Choose a date in the editor.");
  } else if (dates.length > 1) {
    date = "";
    warnings.push(
      "More than one date was mentioned. Choose the intended date in the editor.",
    );
  } else if (/\btomorrow\b/i.test(body)) {
    const next = new Date(`${today}T12:00:00`);
    next.setDate(next.getDate() + 1);
    date = localDate(next);
  } else if (!/\btoday\b/i.test(body) && intent !== "note") {
    warnings.push("The date defaults to today. Review it before saving.");
  }

  if (intent === "task") {
    title =
      title
        .replace(
          /^(?:(?:add|create)(?: a)? task(?: to)?|remind me to|task:)\s*/i,
          "",
        )
        .trim() || "Voice task";
    return { kind: "task", draft: { title, body, date }, warnings };
  }
  if (intent === "note")
    return { kind: "note", draft: { title, body, date }, warnings };

  const currencies = new Set<Currency>();
  if (/(?:₹|\bINR\b|\brupees?\b|\brs\.?\s*\d)/i.test(body))
    currencies.add("INR");
  if (/(?:\$|\bUSD\b|\bdollars?\b)/i.test(body)) currencies.add("USD");
  if (/(?:€|\bEUR\b|\beuros?\b)/i.test(body)) currencies.add("EUR");
  if (/(?:¥|\bJPY\b|\byen\b)/i.test(body)) currencies.add("JPY");
  const currency =
    currencies.size === 1 ? [...currencies][0]! : preferredCurrency;
  if (currencies.size > 1)
    warnings.push(
      "Multiple currencies were mentioned. Choose the intended currency in the editor.",
    );

  const candidates = new Map<number, string>();
  const patterns = [
    new RegExp(
      `(?:[₹$€¥]|\\b(?:INR|USD|EUR|JPY|rs\\.?|rupees?|dollars?|euros?|yen))\\s*${number}(?![\\d.,])`,
      "gi",
    ),
    new RegExp(
      `(?:^|[\\s(])${number}\\s*(?:INR|USD|EUR|JPY|rupees?|dollars?|euros?|yen)\\b`,
      "gi",
    ),
    new RegExp(
      `\\b(?:spent|paid|cost|costs|received|earned|amount(?: of)?)\\s+${number}(?![\\d.,])`,
      "gi",
    ),
  ];
  for (const pattern of patterns)
    for (const match of body.matchAll(pattern))
      candidates.set(
        match.index! + match[0].indexOf(match[1]!),
        match[1]!.replace(/,/g, ""),
      );
  let amount = "";
  const signedAmount =
    /(?:-\s*(?:[₹$€¥]\s*)?\d|[₹$€¥]\s*-\s*\d|\b(?:minus|negative)\b)/i.test(
      body,
    );
  if (signedAmount)
    warnings.push(
      "A negative amount was mentioned. Enter a positive amount and choose expense or income in the editor.",
    );
  else if (candidates.size === 1 && currencies.size < 2) {
    const candidate = [...candidates.values()][0]!;
    try {
      parseMoney(candidate, currency);
      amount = candidate;
    } catch {
      warnings.push("The amount needs correction; no rounding was applied.");
    }
  } else
    warnings.push(
      candidates.size > 1
        ? "Multiple amounts were mentioned. Enter the intended amount in the editor."
        : "No unambiguous money amount was found. Enter it in the editor.",
    );

  return {
    kind: "transaction",
    draft: { title, body, date, amount, currency, type: intent },
    warnings,
  };
}
