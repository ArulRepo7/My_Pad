jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
import {
  analyzeFinance,
  extractReceipt,
  getAIHealth,
  serviceOrigin,
} from "./client";
import type { Transaction } from "../domain/models";

const config = {
  baseUrl: "http://127.0.0.1:8001",
  provider: "ollama" as const,
  token: "session-token",
};
const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});
test.each([
  "ftp://server",
  "https://user:secret@server",
  "https://server/key?token=x",
  "not a url",
])("rejects unsafe service origins %s", (value) => {
  expect(() => serviceOrigin(value)).toThrow();
});
test("checking connectivity never carries content consent or personal data", async () => {
  const mock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      providers: {
        openai: { available: false, model: "" },
        ollama: { available: true, model: "local" },
      },
    }),
  });
  global.fetch = mock;
  await getAIHealth(config);
  expect(mock.mock.calls[0][0]).toBe("http://127.0.0.1:8001/health");
  expect(mock.mock.calls[0][1]).toMatchObject({
    method: "GET",
    headers: { "X-MyPad-Token": "session-token", "X-MyPad-Provider": "ollama" },
  });
  expect(mock.mock.calls[0][1].headers["X-MyPad-Consent"]).toBeUndefined();
  expect(mock.mock.calls[0][1].body).toBeUndefined();
});
test("financial upload minimizes data and separates currencies", async () => {
  const mock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ answer: "Your totals", warnings: [] }),
  });
  global.fetch = mock;
  const tx = {
    id: "private-id",
    kind: "transaction",
    type: "expense",
    title: "Lunch",
    date: "2026-11-30",
    category: "Food",
    amountMinor: "10",
    currency: "INR",
    description: "A private unrelated description",
    deletedAt: null,
  } as Transaction;
  await analyzeFinance(
    config,
    [tx, { ...tx, currency: "USD" }, { ...tx, deletedAt: "now" }],
    "INR",
  );
  const options = mock.mock.calls[0][1];
  expect(options.headers["X-MyPad-Consent"]).toBe("true");
  expect(JSON.parse(options.body)).toEqual({
    currency: "INR",
    asOfDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    transactions: [
      {
        title: "Lunch",
        date: "2026-11-30",
        category: "Food",
        amountMinor: "10",
        type: "expense",
      },
    ],
  });
});
test("invalid model output cannot become financial data", async () => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      merchant: "Shop",
      date: null,
      currency: "INR",
      amount: "0.001",
      category: "Food",
      lineItems: [],
      warnings: [],
    }),
  });
  await expect(
    extractReceipt(config, {
      uri: "blob:receipt",
      lastModified: 0,
      name: "receipt.png",
      mimeType: "image/png",
      file: new File(["image"], "receipt.png"),
    }),
  ).rejects.toThrow();
});
test("malformed response and cancellation return actionable errors", async () => {
  global.fetch = jest
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ answer: 42 }) });
  await expect(getAIHealth(config)).rejects.toThrow("could not be validated");
  const controller = new AbortController();
  controller.abort();
  await expect(getAIHealth(config, controller.signal)).rejects.toThrow(
    "cancelled",
  );
});
