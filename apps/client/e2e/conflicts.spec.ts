import { expect, test } from "@playwright/test";

test("a stale note preserves the draft and can be closed without overwriting another tab", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Shared thought");
  await page
    .getByRole("textbox", { name: "Your note", exact: true })
    .fill("First version");
  await expect(
    page.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();

  const other = await context.newPage();
  await other.goto("/");
  await other
    .getByRole("button", { name: "Open Shared thought", exact: true })
    .click();
  await other
    .getByRole("textbox", { name: "Your note", exact: true })
    .fill("The change from the other tab");
  await expect(
    other.getByText("Saved on this device", { exact: true }),
  ).toBeVisible();

  await page
    .getByRole("textbox", { name: "Your note", exact: true })
    .fill("My unsaved draft");
  await expect(page.getByText("Could not save", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Your note", exact: true }),
  ).toHaveValue("My unsaved draft");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open Shared thought", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Your note", exact: true }),
  ).toHaveValue("The change from the other tab");
  await other.close();
});
