import { test, expect } from "@playwright/test";
test("complete morning on isolated test server", async ({
  browser,
  baseURL,
}) => {
  const login = async (name: string) => {
    const page = await browser.newPage({ baseURL });
    page.on("dialog", (d) => d.accept());
    await page.goto("/");
    await page.getByLabel("Demo account").selectOption(name);
    await page.getByRole("button", { name: "Open workspace" }).click();
    await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
    return page;
  };
  const op = await login("Coordinator");
  await op.getByText("Activity", { exact: true }).click();
  await op.getByText("Reset simulation").click();
  await expect(op.getByRole("status")).toContainText("reset");
  await op.getByText("Trip planner", { exact: true }).first().click();
  await expect(op.getByText("₹20,500").first()).toBeVisible();
  await op.getByText("Send Mandi C for approval").click();
  await expect(op.getByRole("status")).toContainText("plans");
  const asha = await login("Asha");
  await asha.getByRole("button", { name: /^Accept/ }).click();
  await expect(asha.getByRole("status")).toContainText("decisions");
  await expect(op.getByText("Accept", { exact: true })).toBeVisible({
    timeout: 12000,
  });
  await op.getByRole("link", { name: "Road status", exact: true }).click();
  await op
    .locator(".road")
    .filter({ hasText: "X–C" })
    .getByText("Close road")
    .click();
  await expect(op.getByRole("status")).toContainText("road");
  await expect(asha.getByText(/₹60 less/)).toBeVisible({ timeout: 12000 });
  for (const page of [asha, await login("Imran"), await login("Meera")]) {
    await page.reload();
    await page.getByRole("checkbox", { name: /I understand/ }).check();
    await page.getByRole("button", { name: /^Accept revised/ }).click();
    await expect(page.getByRole("status")).toContainText("decisions");
  }
  const driver = await login("Driver");
  await driver.getByText("Confirm availability").click();
  await op.getByRole("link", { name: "Trip planner" }).click();
  await op.getByText("Dispatch truck").click();
  for (const value of ["200", "300", "500"]) {
    await expect(driver.getByRole("spinbutton")).toHaveValue(value, {
      timeout: 12000,
    });
    await driver.getByText("Confirm pickup").click();
  }
  await driver.getByLabel("Handover reference").fill("Test");
  await driver.getByText("Confirm delivery").click();
  await op.getByLabel("Sale slip ID").fill("TEST");
  await op.getByText("Close trip").click();
  await asha.getByRole("link", { name: "Receipts" }).click();
  await expect(asha.getByText(/Actual ₹4,040/)).toBeVisible({ timeout: 12000 });
  await expect(asha.getByText(/acknowledged a reduction of ₹60/)).toBeVisible();
  await asha.getByText("Verify with server").click();
  await expect(asha.getByRole("status")).toContainText("Server record matches");
  const download = asha.waitForEvent("download");
  await asha.getByText("Download JSON").click();
  expect((await download).suggestedFilename()).toBe("receipt.json");
  await asha.getByLabel("Discrepancy").fill("Loading fee correction");
  await asha.getByText("Flag discrepancy").click();
  await op.getByLabel("Correction ₹").fill("10");
  await op.getByLabel("Evidence").fill("Amended slip");
  await op.getByText("Issue linked adjustment").click();
  await expect(asha.getByText(/Actual ₹4,050/)).toBeVisible({ timeout: 12000 });
  await asha.getByRole("button", { name: "Sign out" }).click();
  await expect(asha.getByLabel("Demo account")).toBeVisible();
});
