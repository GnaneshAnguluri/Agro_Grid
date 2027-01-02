import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  preserveOutput: "always",
  timeout: 90000,
  use: {
    actionTimeout: 10000,
    baseURL: process.env.TEST_ORIGIN || "http://127.0.0.1:8011",
    channel: process.platform === "win32" ? "chrome" : undefined,
  },
});
