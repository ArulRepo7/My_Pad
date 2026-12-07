import { makeVoiceDraft } from "./voiceDraft";

test("voice amounts preserve decimal precision and explicit currency", () => {
  expect(
    makeVoiceDraft("Paid USD 12.30 for lunch", "expense", "INR", "2026-11-30")
      .draft,
  ).toMatchObject({ amount: "12.30", currency: "USD", type: "expense" });
});
test("excess precision remains empty for review instead of rounding", () => {
  const result = makeVoiceDraft(
    "Paid 1.235 rupees",
    "expense",
    "INR",
    "2026-11-30",
  );
  expect(result.draft.amount).toBe("");
  expect(result.warnings.join(" ")).toContain("no rounding");
});
test("multiple amounts require human selection", () => {
  expect(
    makeVoiceDraft("Paid 20 dollars and received 5 dollars", "expense", "USD")
      .draft.amount,
  ).toBe("");
});
test("a head count is not interpreted as money", () => {
  expect(
    makeVoiceDraft("Lunch with 3 friends", "expense", "INR").draft.amount,
  ).toBe("");
});
test("relative dates handle the month boundary", () => {
  expect(
    makeVoiceDraft("Remind me to call tomorrow", "task", "INR", "2026-11-30")
      .draft,
  ).toMatchObject({ title: "call tomorrow", date: "2026-12-01" });
});
test.each([
  "Paid -5 rupees",
  "Paid .50 dollars",
  "Paid 1,23 rupees",
  "Paid 5 dollars and paid 5 dollars",
])("ambiguous or malformed money stays blank: %s", (text) => {
  expect(makeVoiceDraft(text, "expense", "INR").draft.amount).toBe("");
});
test("an invalid explicit date must be corrected in the editor", () => {
  expect(
    makeVoiceDraft("Task: call on 2026-02-30", "task", "INR", "2026-11-30")
      .draft.date,
  ).toBe("");
});
test("JPY rejects fractional amounts and blank transcripts reject", () => {
  expect(makeVoiceDraft("Paid 1.5 yen", "expense", "INR").draft.amount).toBe(
    "",
  );
  expect(() => makeVoiceDraft(" ", "note", "INR")).toThrow("Record or enter");
});
