import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Nenhuma violação séria de acessibilidade na tela atual. */
export async function expectNoSeriousA11y(page: Page): Promise<void> {
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

/** A interface não pode expor controle do navegador ou do sistema operacional. */
export async function expectNoNativeChrome(page: Page): Promise<void> {
  const found = await page.evaluate(() => ({
    title: document.querySelectorAll("[title]").length,
    details: document.querySelectorAll("details, summary").length,
    select: document.querySelectorAll("select").length,
    visibleBoxes: [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox], input[type=radio]")]
      .filter((el) => el.offsetParent !== null).length,
    visibleFiles: [...document.querySelectorAll<HTMLInputElement>("input[type=file]")]
      .filter((el) => el.getBoundingClientRect().width > 2).length,
  }));
  expect(found).toEqual({ title: 0, details: 0, select: 0, visibleBoxes: 0, visibleFiles: 0 });
}

export async function noOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}
