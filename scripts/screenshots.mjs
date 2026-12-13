import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";
import { seedDemo } from "./seed-demo.mjs";

const PORT = 4189;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = "/tmp/talvo-shots";
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
mkdirSync("capturas", { recursive: true });
mkdirSync("docs/assets", { recursive: true });

const server = spawn("node", ["dist/main.js"], {
  env: {
    ...process.env,
    PORT: String(PORT),
    TALVO_DB: `${ROOT}/talvo.db`,
    TALVO_ALLOWED_ROOTS: ROOT,
    TALVO_QUARANTINE_DIR: `${ROOT}/quarentena`,
    PIX_KEY: "financeiro@empresa.example",
  },
  stdio: "ignore",
});
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const seeded = await seedDemo(BASE, ROOT);
  const browser = await chromium.launch();
  const [name, value] = seeded.cookie.split("=");
  for (const width of [1440, 1366, 768, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
    });
    await page.goto(BASE);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `capturas/landing-${width}.png` });
    await page.context().addCookies([{ name, value, url: BASE }]);
    await page.goto(BASE);
    await page.getByRole("heading", { name: "Grupos duplicados" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/grupos-${width}.png` });
    if (width === 1440 || width === 390) {
      await page.getByRole("button", { name: "Pastas", exact: true }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `capturas/pastas-${width}.png` });
      await page.getByRole("button", { name: "Economia" }).click();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `capturas/economia-${width}.png` });
    }
    await page.close();
  }
  await browser.close();
  copyFileSync("capturas/landing-1440.png", "docs/assets/landing-1440.png");
  copyFileSync("capturas/grupos-1440.png", "docs/assets/grupos-1440.png");
  copyFileSync("capturas/grupos-390.png", "docs/assets/grupos-390.png");
  process.stdout.write("Capturas gravadas em capturas/ e docs/assets/.\n");
} finally {
  server.kill();
}
