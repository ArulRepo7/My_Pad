import { test, expect } from "@playwright/test";
test.use({
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});
test("a recorded clip is uploaded only after transcription consent", async ({
  page,
}) => {
  let uploads = 0;
  await page.route("**/api/ai/voice/transcribe", async (route) => {
    uploads++;
    expect(route.request().headers()["x-mypad-consent"]).toBe("true");
    expect(route.request().headers()["content-type"]).toContain(
      "multipart/form-data",
    );
    await route.fulfill({ json: { text: "Remind me to call tomorrow" } });
  });
  await page.goto("/");
  await page.getByRole("tab", { name: "AI assistant", exact: true }).click();
  await page
    .getByRole("textbox", { name: "AI service URL", exact: true })
    .fill("http://127.0.0.1:4173");
  await page.getByRole("button", { name: "Voice", exact: true }).click();
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(page.getByText("1 / 60 seconds", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Stop recording", exact: true })
    .click();
  await expect(
    page.getByText(
      "Recording ready on this device. Nothing has been uploaded.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(uploads).toBe(0);
  await page
    .getByRole("button", { name: "Transcribe recording", exact: true })
    .click();
  expect(uploads).toBe(0);
  await page
    .getByRole("button", { name: "Send audio & transcribe", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Voice transcript", exact: true }),
  ).toHaveValue("Remind me to call tomorrow");
  expect(uploads).toBe(1);
  await page.getByRole("button", { name: "task", exact: true }).click();
  await page.getByRole("button", { name: "Review draft", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Title", exact: true }),
  ).toHaveValue("call tomorrow");
});
