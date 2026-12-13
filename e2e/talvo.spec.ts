import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { seedDemo } from "../scripts/seed-demo.mjs";

const BASE = "http://127.0.0.1:4181";
const ROOT = "/tmp/talvo-e2e";

test("landing sem overflow e sem erro de console nas 4 larguras", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  for (const width of [1440, 1366, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /mesmo arquivo/i })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("fluxo completo: grupos, quarentena com modal, restauração e Pix parcial", async ({ page }) => {
  const seeded = await seedDemo(BASE, ROOT, "e2e@empresa.example");
  const [name, value] = seeded.cookie.split("=");
  await page.context().addCookies([{ name: name ?? "", value: value ?? "", url: BASE }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Grupos duplicados" })).toBeVisible();
  await expect(page.getByText("contrato-2026.pdf").first()).toBeVisible();
  await expect(page.getByText(/mantida/).first()).toBeVisible();
  await expect(page.getByText(/SHA-256/)).toHaveCount(0);
  await page.getByPlaceholder(/Buscar por nome/).fill("contrato");
  await expect(page.getByText("contrato-2026.pdf").first()).toBeVisible();
  await page.getByRole("button", { name: "Detalhes" }).first().click();
  await expect(page.getByText(/SHA-256/)).toBeVisible();
  await page.getByPlaceholder(/Buscar por nome/).fill("");

  // Quarentena só depois da confirmação no modal próprio.
  await page.getByRole("button", { name: /Mover para a quarentena/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Sim, mover para a quarentena" }).click();
  await expect(page.getByText(/→ Quarentena/)).toBeVisible();
  await expect(page.locator(".toast-flutuante")).toBeVisible();
  expect(existsSync(join(seeded.empresa, "backup", "contrato-2026 (1).pdf"))).toBe(true);
  expect(existsSync(join(seeded.empresa, "contratos", "contrato-2026.pdf"))).toBe(false);

  await page.getByRole("button", { name: "Ver quarentena" }).click();
  await expect(page.getByRole("heading", { name: /Quarentena/ })).toBeVisible();
  await page.getByRole("button", { name: "Restaurar" }).first().click();
  await expect(page.getByText("Salvo.")).toBeVisible();

  await page.getByRole("button", { name: "Economia" }).click();
  await expect(page.getByText("Histórico de varreduras")).toBeVisible();
  await expect(page.locator(".resumo")).toHaveCount(0);
  await expect(page.getByText(/Varreduras concluídas:/)).toBeVisible();

  await page.getByRole("button", { name: "Pastas" }).click();
  await expect(page.getByRole("button", { name: "Varrer agora" }).first()).toHaveClass(/btn-vazado/);
  await page.getByRole("button", { name: "Autorizar uma pasta" }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Pasta");
  await expect(page.getByRole("dialog")).toContainText("Regra e agendamento");
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

  await page.getByRole("button", { name: "Plano e faturas" }).click();
  await page.getByRole("button", { name: "Pagar", exact: true }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Valor a pagar agora").fill("74,50");
  await page.getByRole("dialog").getByRole("button", { name: "Pagar", exact: true }).click();
  await expect(page.getByText(/pix ·/)).toBeVisible();

  // Mobile: barra inferior e tabela sem overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Grupos duplicados" }).click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
