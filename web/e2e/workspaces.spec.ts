import { test, expect, type Browser, type Page } from "@playwright/test";
async function login(browser: Browser, username: string, mobile = false) {
  const page = await browser.newPage({
    baseURL: process.env.TEST_ORIGIN || "http://127.0.0.1:8011",
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1440, height: 1000 },
  });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  await page.getByLabel("Demo account").selectOption(username);
  await page.getByRole("button", { name: "Open workspace" }).click();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  return page;
}
async function reset(page: Page) {
  await page.getByRole("link", { name: "Activity" }).click();
  await page.getByText("Reset simulation").click();
  await expect(page.getByRole("status")).toContainText("reset");
  await page.getByRole("link", { name: "Trip planner" }).click();
}
test("alternate market requires review and fresh consent", async ({
  browser,
}, info) => {
  const ops = await login(browser, "Coordinator");
  await reset(ops);
  await expect(ops.locator(".summary")).not.toContainText(/Â|â€/);
  await ops.screenshot({
    path: info.outputPath("dashboard.png"),
    fullPage: true,
  });
  await ops.getByText("Send Mandi C for approval").click();
  await expect(ops.getByRole("status")).toContainText("plans");
  await ops.getByRole("link", { name: "Road status", exact: true }).click();
  await ops
    .locator(".road")
    .filter({ hasText: "X–C" })
    .getByText("Close road")
    .click();
  await expect(ops.getByRole("status")).toContainText("road");
  const farmer = await login(browser, "Asha", true);
  await expect(
    farmer.getByRole("button", { name: /Accept revised/ }),
  ).toBeDisabled();
  await expect(farmer.getByText("Request C")).toHaveCount(0);
  await expect(farmer.getByText(/₹60 less/)).toBeVisible();
  expect(
    await farmer.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await farmer.screenshot({
    path: info.outputPath("consent.png"),
    fullPage: true,
  });
  await farmer.getByText("Request A", { exact: true }).click();
  await expect(farmer.getByRole("status")).toContainText("decisions");
  await ops.reload();
  await ops.getByRole("link", { name: "Trip planner" }).click();
  await expect(ops.getByText("Dispatch truck")).toHaveCount(0);
  await ops.getByRole("button", { name: /Propose Mandi A/ }).click();
  await expect(
    farmer.getByText("₹3,760", { exact: true }).first(),
  ).toBeVisible();
  await expect(farmer.getByText(/₹280 less/)).toBeVisible({ timeout: 12000 });
  await farmer.getByRole("button", { name: "Decline" }).click();
  await expect(farmer.getByRole("status")).toContainText("decisions");
  await expect(ops.getByText("Draft", { exact: true }).first()).toBeVisible({
    timeout: 12000,
  });
  await expect(farmer.getByText("Submit harvest")).toBeVisible();
});
test("buyer, storage, draft and planning tools", async ({ browser }) => {
  const op = await login(browser, "Coordinator");
  await reset(op);
  await op.getByRole("link", { name: "Scenarios" }).click();
  await op.getByText("Run scenario").click();
  await expect(op.getByText(/Mandi C · ₹20,192/)).toBeVisible();
  await op.getByText("Compare fleet").click();
  await expect(op.getByText(/80% utilized/)).toBeVisible();
  const farmer = await login(browser, "Meera", true);
  await farmer.getByLabel("Landmark").fill("Temple entrance");
  await farmer.getByText("Save draft on device").click();
  await farmer.reload();
  await expect(farmer.getByLabel("Landmark")).toHaveValue("Temple entrance");
  await farmer.getByText("Submit harvest").click();
  await expect(farmer.getByRole("status")).toContainText("lots");
  const buyer = await login(browser, "Market");
  const first = buyer.locator("section").filter({ hasText: "Mandi A" });
  await first.getByLabel("₹/kg").fill("24");
  await first.getByText("Save offer").click();
  await expect(buyer.getByRole("status")).toContainText("offers");
  await op.goto("/ops/map");
  await expect(op.getByText("Send Mandi A for approval")).toBeVisible();
  await op.getByText("Trip settings").click();
  await op.getByLabel(/Asha ·/).uncheck();
  await op.getByText("Recalculate trip").click();
  await expect(op.getByRole("status")).toContainText("settings");
  await op.getByRole("link", { name: "Cold storage" }).click();
  await expect(op.getByText("₹22.11/kg")).toBeVisible();
  await op.getByText("Reserve chamber").click();
  await expect(op.getByRole("status")).toContainText("bookings");
  const store = await login(browser, "Storage");
  await store.getByLabel("Condition").fill("Good");
  await store.getByLabel("Receipt").fill("D-102");
  await store.getByText("Confirm intake").click();
  await store.getByLabel("Destination").fill("Mandi A");
  await store.getByText("Confirm handover").click();
  await expect(store.getByText(/100 kg released/)).toBeVisible();
  await store.getByText("Record reading").click();
  await expect(store.getByText(/12°C/)).toBeVisible();
});

test("offline draft survives reload, reconnects and submits", async ({
  browser,
}) => {
  const op = await login(browser, "Coordinator");
  await reset(op);
  const a = await login(browser, "Imran", true);
  await a.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await a.reload();
  await expect(a.getByLabel("Landmark")).toBeVisible();
  await a.context().setOffline(true);
  await a.reload();
  await a.getByLabel("Landmark").fill("Village gate");
  await a.getByRole("button", { name: "Save on device" }).click();
  await expect(a.getByText(/Saved on device/)).toBeVisible();
  await a.context().setOffline(false);
  await a.reload();
  await expect(a.getByLabel("Landmark")).toHaveValue("Village gate");
  await a.getByText("Submit harvest").click();
  await expect(op.getByText("Village gate")).toBeVisible({ timeout: 12000 });
});

test("coordinator matches a truck and farmer chooses storage after a closure", async ({
  browser,
}) => {
  const op = await login(browser, "Coordinator");
  await reset(op);
  await op.getByText("Auto-pool").click();
  await op.getByText("Apply T2 to draft").click();
  await expect(op.getByText("T2 · 700 kg capacity")).toBeVisible();
  await op.getByText("Auto-pool").click();
  await op.getByText("Apply T1 to draft").click();
  await op.getByText("Send Mandi C for approval").click();
  await expect(op.getByRole("status")).toContainText("plans");
  await op.getByRole("link", { name: "Road status", exact: true }).click();
  await op
    .locator(".road")
    .filter({ hasText: "X–C" })
    .getByText("Close road")
    .click();
  await expect(op.getByRole("status")).toContainText("road");
  await op.getByLabel("Switch demo account").selectOption("Asha");
  await expect(op.getByText(/₹60 less/)).toBeVisible();
  await op.getByText("Reserve cold storage").click();
  await expect(op.getByText(/Cold storage S1 · Reserved/)).toBeVisible();
  await op.getByLabel("Switch demo account").selectOption("Coordinator");
  await expect(op.getByText("800 kg", { exact: true })).toBeVisible();
  await op.getByRole("link", { name: "Cold storage" }).click();
  await expect(op.getByText(/L1 · 200 kg · Reserved/)).toBeVisible();
});
