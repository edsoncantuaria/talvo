import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:4181" },
  webServer: {
    command:
      "npm run build && rm -rf /tmp/talvo-e2e && mkdir -p /tmp/talvo-e2e && " +
      "PORT=4181 TALVO_DB=/tmp/talvo-e2e/talvo.db " +
      "TALVO_ALLOWED_ROOTS=/tmp/talvo-e2e TALVO_QUARANTINE_DIR=/tmp/talvo-e2e/quarentena " +
      "PIX_KEY=financeiro@empresa.example node dist/main.js",
    url: "http://127.0.0.1:4181/api/health",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
