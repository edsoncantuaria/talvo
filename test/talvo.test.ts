import { mkdtempSync, mkdirSync, writeFileSync, existsSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { Db } from "../server/db.js";
import { chooseKeep, nextRun, runDueScans } from "../server/engine.js";
import type { Mailer } from "../server/mail.js";
import { verifyStripeSignature } from "../server/util.js";
import { createHmac } from "node:crypto";

const root = mkdtempSync(join(tmpdir(), "talvo-test-"));
const filesDir = join(root, "empresa");
const quarantineDir = join(root, "quarentena");
process.env.TALVO_ALLOWED_ROOTS = root;
process.env.TALVO_QUARANTINE_DIR = quarantineDir;
process.env.DUPFIND_BIN = join(process.cwd(), "dupfind");

const sent: { to: string; text: string }[] = [];
const mailer: Mailer = {
  async send(to, _subject, text) { sent.push({ to, text }); },
};

function makeTree(): void {
  mkdirSync(join(filesDir, "contratos"), { recursive: true });
  mkdirSync(join(filesDir, "backup"), { recursive: true });
  const data = Buffer.alloc(300_000, "talvo-");
  writeFileSync(join(filesDir, "contratos", "contrato.bin"), data);
  writeFileSync(join(filesDir, "backup", "contrato-copia.bin"), data);
  writeFileSync(join(filesDir, "contratos", "unico.txt"), "unico\n");
  const old = new Date("2026-01-01T10:00:00Z");
  const newer = new Date("2026-02-01T10:00:00Z");
  utimesSync(join(filesDir, "contratos", "contrato.bin"), old, old);
  utimesSync(join(filesDir, "backup", "contrato-copia.bin"), newer, newer);
}

describe("talvo", () => {
  const db = new Db(":memory:");
  const app = createApp({
    db, mailer,
    paymentEnv: { pixKey: "financeiro@empresa.example", pixCity: "SAO PAULO" },
  });
  let cookie = "";

  async function req(path: string, init: RequestInit = {}): Promise<Response> {
    return app.request(path, {
      ...init,
      headers: { "Content-Type": "application/json", cookie, ...(init.headers ?? {}) },
    });
  }

  beforeAll(() => { makeTree(); });

  it("registers, authorizes a folder and scans with the C engine", async () => {
    const res = await req("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Ana", email: "ana@empresa.example", password: "senha-forte-1",
        companyName: "Empresa da Ana",
      }),
    });
    expect(res.status).toBe(201);
    cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookie).toContain("talvo_session=");

    const outside = await req("/api/folders", {
      method: "POST",
      body: JSON.stringify({ label: "Fora", path: "/etc" }),
    });
    expect(outside.status).toBe(403);

    const folderRes = await req("/api/folders", {
      method: "POST",
      body: JSON.stringify({ label: "Servidor", path: filesDir, rule: "newest", schedule: "daily", scheduleTime: "03:00" }),
    });
    expect(folderRes.status).toBe(201);
    const { folder } = await folderRes.json() as { folder: { id: string; nextRunAt: string } };
    expect(folder.nextRunAt).toBeTruthy();

    const scanRes = await req(`/api/folders/${folder.id}/scan`, { method: "POST", body: "{}" });
    expect(scanRes.status).toBe(201);
    const { scan } = await scanRes.json() as { scan: { id: string; groupsCount: number; wastedBytes: number } };
    expect(scan.groupsCount).toBe(1);
    expect(scan.wastedBytes).toBe(300_000);

    const detail = await (await req(`/api/scans/${scan.id}`)).json() as {
      groups: { id: string; files: { path: string; keep: number }[] }[];
    };
    const group = detail.groups[0];
    expect(group).toBeTruthy();
    const kept = group?.files.find((f) => f.keep === 1);
    expect(kept?.path).toContain("contrato-copia.bin");

    const quar = await req(`/api/scans/${scan.id}/quarantine`, {
      method: "POST", body: JSON.stringify({ groupIds: [group?.id] }),
    });
    expect(quar.status).toBe(201);
    expect(existsSync(join(filesDir, "contratos", "contrato.bin"))).toBe(false);
    expect(existsSync(join(filesDir, "backup", "contrato-copia.bin"))).toBe(true);

    const items = await (await req("/api/quarantine")).json() as {
      items: { id: string; status: string }[];
    };
    expect(items.items).toHaveLength(1);
    const restore = await req(`/api/quarantine/${items.items[0]?.id}/restore`, {
      method: "POST", body: "{}",
    });
    expect(restore.status).toBe(200);
    expect(existsSync(join(filesDir, "contratos", "contrato.bin"))).toBe(true);

    const report = await (await req("/api/report")).json() as {
      totals: { scans: number; wasted: number };
    };
    expect(report.totals.scans).toBe(1);
    expect(report.totals.wasted).toBe(300_000);
  });

  it("runs due scheduled scans", async () => {
    db.run("UPDATE folders SET next_run_at = ?", new Date(Date.now() - 1000).toISOString());
    const ran = await runDueScans(db);
    expect(ran).toBe(1);
    const row = db.get<{ nextRunAt: string }>("SELECT next_run_at AS nextRunAt FROM folders");
    expect(new Date(row?.nextRunAt ?? 0).getTime()).toBeGreaterThan(Date.now());
  });

  it("bills the plan with partial Pix in installments", async () => {
    const inv = await (await req("/api/invoices", { method: "POST", body: "{}" })).json() as {
      invoice: { id: string; totalCents: number };
    };
    expect(inv.invoice.totalCents).toBe(14900);
    const pay = await req(`/api/invoices/${inv.invoice.id}/pay`, {
      method: "POST",
      body: JSON.stringify({ provider: "pix", amountCents: 7450, installments: 2 }),
    });
    expect(pay.status).toBe(201);
    const { payment } = await pay.json() as { payment: { pixCode: string; installments: number } };
    expect(payment.pixCode).toContain("br.gov.bcb.pix");
    expect(payment.installments).toBe(2);
    const tooMuch = await req(`/api/invoices/${inv.invoice.id}/pay`, {
      method: "POST",
      body: JSON.stringify({ provider: "pix", amountCents: 999999, installments: 1 }),
    });
    expect(tooMuch.status).toBe(400);
    const badInstallments = await req(`/api/invoices/${inv.invoice.id}/pay`, {
      method: "POST",
      body: JSON.stringify({ provider: "pix", amountCents: 1000, installments: 13 }),
    });
    expect(badInstallments.status).toBe(400);
  });

  it("rejects unsigned Stripe webhooks and accepts signed ones", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    const payload = JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: { metadata: {} } } });
    const bad = await app.request("/api/webhooks/stripe", {
      method: "POST", body: payload, headers: { "stripe-signature": "t=1,v1=bad" },
    });
    expect(bad.status).toBe(401);
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", "whsec_test").update(`${ts}.${payload}`).digest("hex");
    expect(verifyStripeSignature(payload, `t=${ts},v1=${sig}`, "whsec_test")).toBe(true);
    const ok = await app.request("/api/webhooks/stripe", {
      method: "POST", body: payload, headers: { "stripe-signature": `t=${ts},v1=${sig}` },
    });
    expect(ok.status).toBe(200);
  });

  it("sends password reset by e-mail and resets", async () => {
    const res = await req("/api/auth/forgot", {
      method: "POST", body: JSON.stringify({ email: "ana@empresa.example" }),
    });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    const match = /reset=([\w-]+)/.exec(sent[0]?.text ?? "");
    expect(match).toBeTruthy();
    const reset = await req("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ token: match?.[1], password: "outra-senha-2" }),
    });
    expect(reset.status).toBe(200);
    const login = await req("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "ana@empresa.example", password: "outra-senha-2" }),
    });
    expect(login.status).toBe(200);
  });

  it("chooseKeep honors newest, oldest and preferred folder", () => {
    const files = [
      { path: "/a/x.bin", mtime: 100 },
      { path: "/b/x.bin", mtime: 200 },
      { path: "/c/x.bin", mtime: 50 },
    ];
    expect(chooseKeep(files, "newest", "")).toBe(1);
    expect(chooseKeep(files, "oldest", "")).toBe(2);
    expect(chooseKeep(files, "preferred", "/c")).toBe(2);
    expect(chooseKeep(files, "preferred", "/zzz")).toBe(1);
  });

  it("nextRun schedules daily and weekly", () => {
    const from = new Date("2026-12-12T10:00:00");
    expect(nextRun("none", "03:00", from)).toBeNull();
    const daily = new Date(nextRun("daily", "03:00", from) ?? 0);
    expect(daily.getDate()).toBe(13);
    const weekly = new Date(nextRun("weekly", "03:00", from) ?? 0);
    expect(weekly.getDate()).toBe(19);
  });
});
