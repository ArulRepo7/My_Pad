import { expect, test, type Page } from "@playwright/test";

async function stored(page: Page) {
  return page.evaluate(
    () =>
      new Promise<any>((resolve, reject) => {
        const open = indexedDB.open("mypad-local-v1", 1);
        open.onsuccess = () => {
          const db = open.result;
          const req = db
            .transaction("workspace")
            .objectStore("workspace")
            .get("local");
          req.onsuccess = () => {
            resolve(req.result ?? { records: [], settings: {} });
            db.close();
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}
async function openAI(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "AI assistant", exact: true }).click();
  await page
    .getByRole("textbox", { name: "AI service URL", exact: true })
    .fill("http://127.0.0.1:4173");
}
async function pick(
  page: Page,
  button: string,
  name: string,
  mimeType: string,
  contents: string,
) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (
    await chooser
  ).setFiles({ name, mimeType, buffer: Buffer.from(contents) });
}
test("document consent precedes upload and generated note remains a draft", async ({
  page,
}) => {
  let uploads = 0;
  await page.route("**/api/ai/documents/analyze", async (route) => {
    uploads++;
    expect(route.request().headers()["x-mypad-consent"]).toBe("true");
    expect(route.request().headers()["x-mypad-provider"]).toBe("ollama");
    await route.fulfill({
      json: {
        answer: "A budget is a plan for spending.",
        sources: [{ page: 1, excerpt: "A budget is a plan." }],
        warnings: [],
      },
    });
  });
  await openAI(page);
  await pick(
    page,
    "Choose document",
    "budget.txt",
    "text/plain",
    "A budget is a plan.",
  );
  expect(uploads).toBe(0);
  await page
    .getByRole("button", { name: "Summarize document", exact: true })
    .click();
  await expect(
    page.getByText("Send this content for AI processing?", { exact: true }),
  ).toBeVisible();
  expect(uploads).toBe(0);
  await page
    .getByRole("button", { name: "Send to Ollama", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review as a new note", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Your note", exact: true }),
  ).toHaveValue(/A budget/);
  expect((await stored(page)).records).toHaveLength(0);
  await page.getByRole("button", { name: "Save & close", exact: true }).click();
  await expect.poll(async () => (await stored(page)).records.length).toBe(1);
});
test("receipt extraction requires review and saves the corrected exact amount", async ({
  page,
}) => {
  await page.route("**/api/ai/receipts/extract", (route) =>
    route.fulfill({
      json: {
        merchant: "Corner shop",
        date: "2026-11-30",
        currency: "INR",
        amount: "12.35",
        category: "Food",
        lineItems: [],
        warnings: ["Check the total."],
      },
    }),
  );
  await openAI(page);
  await page.getByRole("button", { name: "Receipts", exact: true }).click();
  await pick(
    page,
    "Choose receipt image",
    "receipt.png",
    "image/png",
    "mock image for transport test",
  );
  await page
    .getByRole("button", { name: "Extract receipt details", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Send to Ollama", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Review expense draft", exact: true })
    .click();
  expect((await stored(page)).records).toHaveLength(0);
  await page
    .getByRole("textbox", { name: "Amount", exact: true })
    .fill("13.20");
  await page.getByRole("button", { name: "Save & close", exact: true }).click();
  await expect
    .poll(async () => (await stored(page)).records[0]?.amountMinor)
    .toBe("1320");
});
test("connection preferences never persist the service token", async ({
  page,
}) => {
  await page.route("**/health", (route) =>
    route.fulfill({
      json: {
        providers: {
          openai: { available: true, model: "test" },
          ollama: { available: true, model: "test" },
        },
        capabilities: {
          documents: true,
          receipts: true,
          finance: true,
          voice: true,
        },
      },
    }),
  );
  await openAI(page);
  await page.getByRole("button", { name: "OpenAI", exact: true }).click();
  await page
    .getByRole("textbox", {
      name: "Service access token · optional for localhost",
      exact: true,
    })
    .fill("never-save-this-token");
  await page
    .getByRole("button", { name: "Save connection preferences", exact: true })
    .click();
  await expect
    .poll(async () => (await stored(page)).settings.aiProvider)
    .toBe("openai");
  expect(JSON.stringify(await stored(page))).not.toContain(
    "never-save-this-token",
  );
});
test("voice transcript creates a reviewed expense without automatic AI calls", async ({
  page,
}) => {
  let uploads = 0;
  await page.route("**/api/ai/**", (route) => {
    uploads++;
    return route.abort();
  });
  await openAI(page);
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Voice transcript", exact: true })
    .fill("Spent 12.50 INR on lunch");
  await page.getByRole("button", { name: "expense", exact: true }).click();
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  expect(uploads).toBe(0);
  expect((await stored(page)).records).toHaveLength(0);
  await expect(
    page.getByRole("textbox", { name: "Amount", exact: true }),
  ).toHaveValue("12.50");
});
