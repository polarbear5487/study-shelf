import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

const url = process.env.STUDYSHELF_TEST_URL;
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.ts",
  timeout: 60000,
  workers: 2,
  use: {
    baseURL: url || "http://127.0.0.1:4173/",
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
    screenshot: "only-on-failure",
  },
  webServer: url
    ? undefined
    : {
        command:
          "npm run preview -- --host 127.0.0.1 --port 4173 --strictPort --bypass-lock",
        url: "http://127.0.0.1:4173/",
      },
});
