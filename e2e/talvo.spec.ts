import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { makeDemoTree } from "../scripts/seed-demo.mjs";
import { expectNoNativeChrome, expectNoSeriousA11y, noOverflow } from "./helpers";

const ROOT = "/tmp/talvo-e2e";
const EMPRESA = join(ROOT, "empresa");

test("landing: prova interativa, FAQ, idioma por bandeira, sem controle nativo nem overflow", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  for (const width of [1440, 1366, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /mesmo arquivo/i })).toBeVisible();
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expectNoNativeChrome(page);
  await expectNoSeriousA11y(page);

  // A prova usa a mesma regra do painel: trocar a regra troca a cópia mantida.
  const kept = page.locator(".ficha-copia-prova.mantida");
  await expect(kept).toContainText("backup/contrato-2026 (1).pdf");
  await page.getByRole("radio", { name: "A mais antiga" }).click();
  await expect(kept).toContainText("arquivo/contrato-2026-final.pdf");
  await expect(page.locator(".prova-total")).toContainText("9,2 MB recuperáveis");
  await page.getByRole("button", { name: "Mover para a quarentena" }).click();
  await expect(page.locator(".prova-total")).toContainText("9,2 MB recuperados");
  await expect(page.locator(".ficha-copia-prova.saiu")).toHaveCount(2);
  await page.getByRole("button", { name: "Restaurar as cópias" }).click();
  await expect(page.locator(".prova-total")).toContainText("9,2 MB recuperáveis");

  const faq = page.getByRole("button", { name: "O Talvo apaga arquivos?" });
  await expect(faq).toHaveAttribute("aria-expanded", "false");
  await faq.click();
  await expect(faq).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(/mover as cópias excedentes/)).toBeVisible();

  await page.getByRole("button", { name: /Idioma: Português/ }).click();
  await page.getByRole("option", { name: "English (US)" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("stored three times");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en-US");
  await page.getByRole("button", { name: /Language: English/ }).click();
  await page.getByRole("option", { name: "Español (España)" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("guardado tres veces");
  await page.getByRole("button", { name: /Idioma: Español/ }).click();
  await page.getByRole("option", { name: "Português (Brasil)" }).click();
  expect(errors).toEqual([]);
});

test("movimento: com reduced-motion a prova assenta direto no estado final", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const duration = await page.locator(".ficha-copia-prova").first()
    .evaluate((el) => Number.parseFloat(getComputedStyle(el).transitionDuration));
  expect(duration).toBeLessThan(0.001);
  await page.getByRole("button", { name: "Mover para a quarentena" }).click();
  await expect(page.locator(".ficha-copia-prova.saiu")).toHaveCount(2);
  await expect(page.locator(".prova-total")).toContainText("9,2 MB");
});

test("login: validação sem perder o digitado e senha errada", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await page.getByLabel("E-mail").fill("alguem@empresa.example");
  await page.getByLabel("Senha", { exact: true }).fill("senha-errada-1");
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("alert")).toContainText("não conferem");
  await expect(page.getByLabel("E-mail")).toHaveValue("alguem@empresa.example");
  await page.getByRole("button", { name: "Mostrar a senha" }).click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute("type", "text");
  await expectNoSeriousA11y(page);
});

test("jornada completa: cadastro, pasta, varredura, regra, quarentena, restauração, agenda, exportação, cobrança, relogin e isolamento", async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  makeDemoTree(ROOT);
  const email = `jornada-${Date.now()}@empresa.example`;
  const senha = "senha-da-jornada-1";
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  // Cadastro com validação inline.
  await page.getByRole("button", { name: "Autorizar a primeira pasta" }).click();
  await page.getByRole("button", { name: "Criar a conta" }).last().click();
  await expect(page.getByText("Informe o nome (mínimo 2 letras).")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill("Ana Ribeiro");
  await page.getByLabel("Nome da empresa").fill("Ribeiro Contabilidade");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Criar a conta" }).last().click();

  // Vazio guiado: primeira pasta; caminho fora da raiz é recusado e o digitado permanece.
  await expect(page.getByRole("heading", { name: "Grupos duplicados" })).toBeVisible();
  await expect(page.locator(".passos-onboarding li")).toHaveCount(3);
  await expectNoNativeChrome(page);
  await page.getByRole("button", { name: "Autorizar a primeira pasta" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nome da pasta").fill("Servidor de arquivos");
  await dialog.getByLabel("Caminho no servidor").fill("/etc");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByRole("alert")).toContainText("raízes autorizadas");
  await expect(dialog.getByLabel("Nome da pasta")).toHaveValue("Servidor de arquivos");
  await dialog.getByLabel("Caminho no servidor").fill("pasta-relativa");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog.getByText("começando com /")).toBeVisible();
  await dialog.getByLabel("Caminho no servidor").fill(EMPRESA);
  await expectNoSeriousA11y(page);
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);

  // Varredura real do motor C; a revisão mostra o grupo criado de arquivos reais.
  await page.getByRole("button", { name: "Varrer agora" }).click();
  await expect(page.getByRole("button", { name: /contrato-2026/ }).first()).toBeVisible();
  await expect(page.locator(".detalhe")).toContainText("contrato-2026 (1).pdf");
  await expect(page.locator(".copia-item.mantida")).toContainText("backup/contrato-2026 (1).pdf");

  // Trocar a regra reflete na revisão sem nova varredura.
  await page.getByRole("radio", { name: "A mais antiga" }).click();
  await expect(page.locator(".copia-item.mantida")).toContainText("arquivo/contrato-2026-final.pdf");
  await page.getByRole("radio", { name: "A mais nova" }).click();
  await expect(page.locator(".copia-item.mantida")).toContainText("backup/contrato-2026 (1).pdf");

  // Quarentena só depois do modal; nada é apagado.
  await page.getByRole("checkbox", { name: "contrato-2026.pdf" }).click();
  await page.getByRole("button", { name: "Mover para a quarentena" }).first().click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancelar" }).click();
  expect(existsSync(join(EMPRESA, "contratos", "contrato-2026.pdf"))).toBe(true);
  await page.getByRole("button", { name: "Mover para a quarentena" }).first().click();
  await page.getByRole("button", { name: "Sim, mover para a quarentena" }).click();
  await expect(page.locator(".toast-flutuante")).toContainText("→ Quarentena");
  expect(existsSync(join(EMPRESA, "contratos", "contrato-2026.pdf"))).toBe(false);
  expect(existsSync(join(EMPRESA, "backup", "contrato-2026 (1).pdf"))).toBe(true);
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  await expect(page.locator(".grupo-linha.resolvido")).toHaveCount(1);

  // Tela da quarentena e Economia conversam com a revisão.
  await page.locator(".toast-flutuante").getByRole("button", { name: "Ver a quarentena" }).click();
  await expect(page.getByRole("heading", { name: "Quarentena" })).toBeVisible();
  await expect(page.locator(".quarentena-item")).toHaveCount(2);
  await page.getByRole("button", { name: "Economia", exact: true }).click();
  await expect(page.locator(".resumo-lista")).toContainText("9,2 MB");
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar o relatório em CSV" }).click();
  expect((await csv).suggestedFilename()).toBe("talvo-economia.csv");

  // Restaurar volta ao caminho original.
  await page.getByRole("button", { name: "Quarentena", exact: true }).click();
  await page.getByRole("button", { name: "Restaurar a cópia" }).first().click();
  await expect(page.locator(".toast-flutuante")).toContainText("restaurada");
  await page.getByRole("button", { name: "Restaurar a cópia" }).first().click();
  await expect.poll(() => existsSync(join(EMPRESA, "contratos", "contrato-2026.pdf"))).toBe(true);
  expect(existsSync(join(EMPRESA, "arquivo", "contrato-2026-final.pdf"))).toBe(true);

  // Varrer de novo reflete o estado atual; exportação dos grupos em CSV.
  await page.getByRole("button", { name: "Pastas", exact: true }).click();
  await page.getByRole("button", { name: "Varrer agora" }).click();
  await page.getByRole("button", { name: "Grupos duplicados", exact: true }).click();
  await expect(page.locator(".grupo-linha")).toHaveCount(3);

  // Agendar semanal com hora própria, remarcar e cancelar.
  await page.getByRole("button", { name: "Pastas", exact: true }).click();
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await page.getByRole("switch", { name: "Varredura agendada" }).click();
  await page.getByRole("radio", { name: "Toda semana" }).click();
  await page.getByRole("button", { name: /^Horário/ }).click();
  await page.getByRole("button", { name: "07", exact: true }).click();
  await page.getByRole("button", { name: "30", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator(".pasta-dados")).toContainText("07:30");
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Cancelar o agendamento" }).click();
  await expect(page.locator(".toast-flutuante")).toContainText("Agendamento cancelado");
  await expect(page.locator(".pasta-dados")).toContainText("Manual");

  // Empresa com foto: arquivo escolhido, prévia, validação de tipo.
  await page.getByRole("button", { name: "Empresa", exact: true }).click();
  writeFileSync(join(ROOT, "nota.txt"), "nao e imagem");
  await page.locator("input[type=file]").setInputFiles(join(ROOT, "nota.txt"));
  await expect(page.getByRole("alert")).toContainText("Formato não aceito");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
  await page.locator("input[type=file]").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".foto-campo img")).toBeVisible();
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.locator(".trilho-marca .marca-logo")).toBeVisible();
  const backup = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar o backup" }).click();
  const file = await (await backup).path();
  const backupText = readFileSync(file ?? "", "utf8");
  expect(JSON.parse(backupText).format).toBe("talvo-backup-1");
  expect(backupText).not.toMatch(/scrypt|password/i);

  // Plano: pagamento parcial, cancelar cobrança pendente preservando o pago.
  await page.getByRole("button", { name: "Plano e faturas", exact: true }).click();
  await page.getByRole("button", { name: "Gerar a fatura do plano" }).click();
  await page.getByRole("button", { name: "Pagar", exact: true }).click();
  await page.getByLabel("Valor a pagar agora").fill("500,00");
  await page.getByRole("dialog").getByRole("button", { name: "Gerar a cobrança" }).click();
  await expect(page.getByRole("dialog").getByText(/no máximo o saldo/)).toBeVisible();
  await page.getByLabel("Valor a pagar agora").fill("74,50");
  await page.getByRole("spinbutton", { name: "Parcelas" }).focus();
  await page.keyboard.press("ArrowUp");
  await page.getByRole("dialog").getByRole("button", { name: "Gerar a cobrança" }).click();
  await expect(page.locator(".pagamentos")).toContainText("Pix");
  await expect(page.locator(".pagamentos")).toContainText("2×");
  await page.getByRole("button", { name: "Cancelar a cobrança" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sim, cancelar a cobrança" }).click();
  await expect(page.locator(".pagamentos")).toContainText("Cancelada");
  await expect(page.locator(".resumo-fatura")).toContainText("R$ 0,00");

  // Sair e relogar: tudo persiste.
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Grupos duplicados" })).toBeVisible();
  await expect(page.locator(".grupo-linha")).toHaveCount(3);

  // Isolamento: outra empresa não vê nada; anônimo recebe 401.
  const outra = await browser.newContext();
  const reg = await outra.request.post("/api/auth/register", {
    data: { name: "Beto", email: `outra-${Date.now()}@empresa.example`, password: "outra-senha-1", companyName: "Outra Ltda" },
  });
  expect(reg.status()).toBe(201);
  expect(((await (await outra.request.get("/api/folders")).json()) as { folders: unknown[] }).folders).toHaveLength(0);
  expect(((await (await outra.request.get("/api/quarantine")).json()) as { items: unknown[] }).items).toHaveLength(0);
  expect(((await (await outra.request.get("/api/invoices")).json()) as { invoices: unknown[] }).invoices).toHaveLength(0);
  expect((await request.get("/api/folders")).status()).toBe(401);
  await outra.close();
});

test("celular: navegação inferior, folha de detalhe e sem overflow", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const email = `celular-${Date.now()}@empresa.example`;
  const reg = await page.request.post("/api/auth/register", {
    data: { name: "Carla", email, password: "senha-celular-1", companyName: "Celular Ltda" },
  });
  expect(reg.status()).toBe(201);
  makeDemoTree(ROOT);
  const folder = await (await page.request.post("/api/folders", {
    data: { label: "Servidor", path: EMPRESA, rule: "newest" },
  })).json() as { folder: { id: string } };
  await page.request.post(`/api/folders/${folder.folder.id}/scan`, { data: {} });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Grupos duplicados" })).toBeVisible();
  expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  await expectNoNativeChrome(page);
  await expectNoSeriousA11y(page);
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button, a, [role=checkbox], [role=radio]")]
    .filter((el) => el.offsetParent !== null)
    .map((el) => ({ n: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 24), h: el.getBoundingClientRect().height, w: el.getBoundingClientRect().width }))
    .filter((b) => b.h < 40 || b.w < 40));
  expect(small).toEqual([]);

  await page.getByRole("button", { name: /contrato-2026/ }).first().click();
  await expect(page.locator(".detalhe.aberto")).toBeVisible();
  await page.locator(".detalhe-fechar").click();
  for (const name of ["Pastas", "Quarentena", "Economia", "Plano e faturas", "Empresa", "Grupos duplicados"]) {
    await page.getByRole("button", { name, exact: true }).click();
    expect(await noOverflow(page)).toBeLessThanOrEqual(0);
  }
  await context.close();
});

test("axe: sem violação séria nas seis telas do painel e com a navegação recolhida", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const reg = await page.request.post("/api/auth/register", {
    data: { name: "Dora", email: `axe-${Date.now()}@empresa.example`, password: "senha-axe-1234", companyName: "Axe Ltda" },
  });
  expect(reg.status()).toBe(201);
  makeDemoTree(ROOT);
  const folder = await (await page.request.post("/api/folders", {
    data: { label: "Servidor", path: EMPRESA, rule: "newest" },
  })).json() as { folder: { id: string } };
  await page.request.post(`/api/folders/${folder.folder.id}/scan`, { data: {} });
  const invoice = await (await page.request.post("/api/invoices", { data: {} })).json() as { invoice: { id: string } };
  await page.request.post(`/api/invoices/${invoice.invoice.id}/pay`, { data: { provider: "pix", amountCents: 5000, installments: 1 } });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Grupos duplicados" })).toBeVisible();
  for (const name of ["Grupos duplicados", "Pastas", "Quarentena", "Economia", "Plano e faturas", "Empresa"]) {
    await page.getByRole("button", { name, exact: true }).first().click();
    await expectNoNativeChrome(page);
    await expectNoSeriousA11y(page);
  }
  await page.getByRole("button", { name: "Recolher a navegação" }).click();
  await page.getByRole("button", { name: "Pastas", exact: true }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("Pastas");
  await expectNoSeriousA11y(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "Expandir a navegação" })).toHaveAttribute("aria-pressed", "true");
  await context.close();
});
