import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";
import { seedDemo } from "./seed-demo.mjs";

const PORT = 4189;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = "/tmp/talvo-shots";
const OUT = "capturas-depois";
rmSync(ROOT, { recursive: true, force: true });
mkdirSync(ROOT, { recursive: true });
mkdirSync(OUT, { recursive: true });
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

async function shot(page, name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const seeded = await seedDemo(BASE, ROOT);
  const browser = await chromium.launch();
  const [name, value] = seeded.cookie.split("=");
  const sizes = [[1440, [1440, 900]], [390, [390, 844]]];

  for (const [width, [w, h]] of sizes) {
    const anon = await browser.newPage({ viewport: { width: w, height: h } });
    await anon.goto(BASE);
    await shot(anon, `landing-inicial-${width}`);
    await anon.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await shot(anon, `landing-fim-${width}`);
    await anon.evaluate(() => window.scrollTo(0, 0));
    await anon.getByRole("button", { name: "Mover para a quarentena" }).click();
    await shot(anon, `landing-prova-quarentena-${width}`);
    await anon.getByRole("button", { name: /Já existe conta|Entrar/ }).first().click();
    await shot(anon, `login-${width}`);
    await anon.close();

    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.context().addCookies([{ name, value, url: BASE }]);
    await page.goto(BASE);
    await page.getByRole("heading", { name: "Grupos duplicados" }).first().waitFor();
    await shot(page, `sistema-${width}`);
    await page.getByRole("button", { name: /contrato-2026/ }).first().click();
    await shot(page, `revisao-detalhe-${width}`);
    const sheetClose = page.locator(".detalhe.aberto .detalhe-fechar");
    if (await sheetClose.isVisible()) await sheetClose.click();
    for (const [label, file] of [["Pastas", "pastas"], ["Quarentena", "quarentena"], ["Economia", "economia"], ["Plano e faturas", "plano"], ["Empresa", "empresa"]]) {
      await page.getByRole("button", { name: label, exact: true }).first().click();
      await shot(page, `${file}-${width}`);
    }
    await page.close();
  }

  const modal = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await modal.context().addCookies([{ name, value, url: BASE }]);
  await modal.goto(BASE);
  await modal.getByRole("button", { name: "Pastas", exact: true }).first().click();
  await modal.getByRole("button", { name: "Autorizar uma pasta" }).first().click();
  await shot(modal, "pasta-modal-1440");
  await modal.close();

  await browser.close();
  copyFileSync(`${OUT}/landing-inicial-1440.png`, "docs/assets/landing-1440.png");
  copyFileSync(`${OUT}/revisao-detalhe-1440.png`, "docs/assets/grupos-1440.png");
  copyFileSync(`${OUT}/revisao-detalhe-390.png`, "docs/assets/grupos-390.png");
  copyFileSync(`${OUT}/economia-1440.png`, "docs/assets/economia-1440.png");
  copyFileSync(`${OUT}/landing-inicial-1440.png`, "web/public/og.png");
  process.stdout.write(`Capturas gravadas em ${OUT}/ e docs/assets/.\n`);
} finally {
  server.kill();
}
