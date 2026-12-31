import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 90000,
  use: {
    baseURL: process.env.TEST_ORIGIN || "http://127.0.0.1:8011",
    channel: process.platform === "win32" ? "chrome" : undefined,
  },
});
