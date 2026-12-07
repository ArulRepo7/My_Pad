import { expect, test, Page } from "@playwright/test";
async function addTransaction(page: Page, title: string, amount: string) {
  await page.getByRole("button", { name: "Add expense", exact: true }).click();
  await page.getByRole("textbox", { name: "Title", exact: true }).fill(title);
  await page.getByRole("textbox", { name: "Amount", exact: true }).fill(amount);
  await page.getByRole("button", { name: "Save & close" }).click();
  await expect(page.getByText("New transaction", { exact: true })).toHaveCount(
    0,
  );
}
test("task completion survives reload without duplicating calendar records", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Remaining budget", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Read twenty pages");
  await page.getByRole("button", { name: "Save & close" }).click();
  await page
    .getByRole("checkbox", { name: "Complete Read twenty pages" })
    .click();
  await expect(
    page.getByText("1 completed today", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "Complete Read twenty pages" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page.getByRole("tab", { name: "Calendar", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "Complete Read twenty pages" }),
  ).toHaveCount(1);
});
test("note autosave, search, and offline cold launch preserve local data", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Quiet ideas");
  await page
    .getByRole("textbox", { name: "Your note", exact: true })
    .fill("An offline thought worth keeping.");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("button", { name: "Close dialog" })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Search workspace" }).click();
  await page
    .getByRole("textbox", { name: "Search", exact: true })
    .fill("offline thought");
  await expect(
    page.getByText("Quiet ideas", { exact: true }).last(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Open Quiet ideas" }),
  ).toBeVisible();
  await expect(
    page.getByText("Offline · saved locally", { exact: true }),
  ).toBeVisible();
});
test("finance is exact and budgets remain hidden until configured", async ({
  page,
}) => {
  await page.goto("/");
  await addTransaction(page, "Tea", "0.10");
  await addTransaction(page, "Coffee", "0.20");
  await expect(page.getByText("₹0.30", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Finance", exact: true }).click();
  await expect(page.getByText("Your budgets", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Open settings" }).click();
  await page.getByRole("button", { name: "Enabled", exact: true }).click();
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByText("Your budgets", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Create budget", exact: true })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("A thoughtful day");
  await page.getByRole("textbox", { name: "Amount", exact: true }).fill("1.00");
  await page.getByRole("button", { name: "Save & close" }).click();
  await expect(page.getByText("₹0.70", { exact: false }).first()).toBeVisible();
});
test("mobile navigation fits the screen and event validation preserves the editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "New event", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Morning walk");
  await page
    .getByRole("textbox", { name: "End time · HH:mm", exact: true })
    .fill("08:00");
  await page.getByRole("button", { name: "Save & close" }).click();
  await expect(
    page.getByText("The event must end after it starts.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "End time · HH:mm", exact: true })
    .fill("10:00");
  await page.getByRole("button", { name: "Save & close" }).click();
  await expect(
    page.getByRole("button", { name: /^Morning walk/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/calendar-mobile.png",
    fullPage: true,
  });
});
