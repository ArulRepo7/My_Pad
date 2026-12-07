import { test, expect, Page } from "@playwright/test";
import path from "node:path";
async function library(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Documents", exact: true }).click();
}
async function pick(page: Page, file: string) {
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Import document", exact: true })
    .click();
  await (await chooser).setFiles(path.join(__dirname, "fixtures", file));
  await page
    .getByRole("button", { name: `Read ${file}`, exact: true })
    .waitFor();
}
test("PDF page navigation, cached search, zoom and reading position survive reopening offline", async ({
  page,
  context,
}) => {
  await library(page);
  await pick(page, "reader.pdf");
  await page
    .getByRole("button", { name: "Read reader.pdf", exact: true })
    .click();
  const frame = page.frameLocator('iframe[title="Document pages"]');
  await expect(frame.locator("#content canvas")).toBeVisible();
  await page.getByRole("button", { name: "Next page", exact: true }).click();
  await expect(frame.locator(".textLayer")).toContainText("Electricity page 2");
  await page
    .getByRole("textbox", { name: "Find in document", exact: true })
    .fill("Electricity");
  await page.getByRole("button", { name: "Find", exact: true }).click();
  await expect(page.getByText("1 / 2 matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next match", exact: true }).click();
  await expect(page.getByText("2 / 2 matches", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zoom in", exact: true }).click();
  await page.getByRole("button", { name: "Close reader", exact: true }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("tab", { name: "Documents", exact: true }).click();
  await page
    .getByRole("button", { name: "Read reader.pdf", exact: true })
    .click();
  await expect(frame.locator(".textLayer")).toContainText("Electricity page 2");
  await expect(page.getByText("125%", { exact: true })).toBeVisible();
});
for (const file of ["reader.docx", "reader.png", "reader.jpg"])
  test(`opens local ${file}`, async ({ page }) => {
    await library(page);
    await pick(page, file);
    await page
      .getByRole("button", { name: `Read ${file}`, exact: true })
      .click();
    const frame = page.frameLocator('iframe[title="Document pages"]');
    if (file.endsWith("docx")) {
      await expect(frame.locator(".prose")).toContainText(
        "Electricity in a Word document.",
      );
      await expect(frame.locator("table")).toContainText("Voltage");
    } else {
      await expect(frame.locator("img")).toBeVisible();
      await page.getByRole("button", { name: "Rotate", exact: true }).click();
      await expect(frame.locator("img")).toHaveCSS("transform", /matrix/);
    }
    await page
      .getByRole("button", { name: "Close reader", exact: true })
      .click();
  });
test("TXT reading, rename, trash and restore keep a stable local original", async ({
  page,
}) => {
  await library(page);
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Import document", exact: true })
    .click();
  await (
    await chooser
  ).setFiles({
    name: "reading.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("A sentence about electricity.\n".repeat(300)),
  });
  await page
    .getByRole("button", { name: "Read reading.txt", exact: true })
    .click();
  const frame = page.frameLocator('iframe[title="Document pages"]');
  await expect(frame.locator(".prose")).toContainText(
    "A sentence about electricity.",
  );
  await page.getByRole("button", { name: "Close reader", exact: true }).click();
  await page
    .getByRole("button", { name: "Rename or move", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Document name", exact: true })
    .fill("Learning");
  await page
    .getByRole("button", { name: "Save document details", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Move to trash", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Confirm move to trash", exact: true })
    .click();
  await page.getByRole("button", { name: "Trash", exact: true }).click();
  await page
    .getByRole("button", { name: "Restore document", exact: true })
    .click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Read Learning", exact: true }),
  ).toBeVisible();
});
