import { createHmac } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { Db } from "../server/db.js";
import { nextRun } from "../server/engine.js";
import { csvCell } from "../server/exports.js";

const root = mkdtempSync(join(tmpdir(), "talvo-fluxo-"));
const filesDir = join(root, "empresa");
process.env.TALVO_ALLOWED_ROOTS = root;
process.env.TALVO_QUARANTINE_DIR = join(root, "quarentena");
process.env.DUPFIND_BIN = join(process.cwd(), "dupfind");

function makeTree(): void {
  for (const dir of ["a", "b"]) mkdirSync(join(filesDir, dir), { recursive: true });
  const data = Buffer.alloc(200_000, "fluxo-");
  writeFileSync(join(filesDir, "a", "=planilha.bin"), data);
  writeFileSync(join(filesDir, "b", "planilha-copia.bin"), data);
  utimesSync(join(filesDir, "a", "=planilha.bin"), new Date("2026-01-01T10:00:00Z"), new Date("2026-01-01T10:00:00Z"));
  utimesSync(join(filesDir, "b", "planilha-copia.bin"), new Date("2026-03-01T10:00:00Z"), new Date("2026-03-01T10:00:00Z"));
}

describe("fluxo da conta", () => {
  const db = new Db(":memory:");
  const app = createApp({
    db, mailer: { async send() { /* sem e-mail neste teste */ } },
    paymentEnv: { pixKey: "financeiro@empresa.example", pixCity: "SAO PAULO" },
  });
  const jar: Record<string, string> = { ana: "", beto: "" };

  async function call(who: string, path: string, init: RequestInit = {}): Promise<Response> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (jar[who]) headers.cookie = jar[who] as string;
    return app.request(path, { ...init, headers: { ...headers, ...(init.headers as object ?? {}) } });
  }
  async function signUp(who: string, email: string, proto?: string): Promise<Response> {
    const res = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(proto ? { "x-forwarded-proto": proto } : {}) },
      body: JSON.stringify({ name: who, email, password: "senha-forte-1", companyName: `Empresa ${who}` }),
    });
    jar[who] = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    return res;
  }

  let folderId = "";
  let scanId = "";
  let groupId = "";

  beforeAll(() => { makeTree(); });

  it("marca o cookie como Secure atrás de HTTPS e lista as raízes autorizadas", async () => {
    const res = await signUp("ana", "ana@empresa.example", "https");
    expect(res.headers.get("set-cookie")).toMatch(/Secure/i);
    const plain = await signUp("beto", "beto@empresa.example");
    expect(plain.headers.get("set-cookie")).not.toMatch(/Secure/i);
    const roots = await (await call("ana", "/api/roots")).json() as { roots: string[] };
    expect(roots.roots.some((r) => root.endsWith(r.split("/").pop() ?? "") || r.length > 1)).toBe(true);
    expect((await app.request("/api/roots")).status).toBe(401);
  });

  it("agenda semanal em dia da semana, remarca e cancela o agendamento", async () => {
    const from = new Date("2026-12-15T10:00:00"); // terça
    const friday = new Date(nextRun("weekly", "08:30", from, 5) ?? 0);
    expect(friday.getDay()).toBe(5);
    expect(friday.getHours()).toBe(8);
    const sameDayLater = new Date(nextRun("weekly", "18:00", from, 2) ?? 0);
    expect(sameDayLater.getDate()).toBe(15);
    const nextWeek = new Date(nextRun("weekly", "08:00", from, 2) ?? 0);
    expect(nextWeek.getDate()).toBe(22);

    const created = await call("ana", "/api/folders", {
      method: "POST",
      body: JSON.stringify({ label: "Servidor", path: filesDir, schedule: "weekly", scheduleTime: "07:15", scheduleDay: 3 }),
    });
    expect(created.status).toBe(201);
    const { folder } = await created.json() as { folder: { id: string; nextRunAt: string; scheduleDay: number } };
    folderId = folder.id;
    expect(new Date(folder.nextRunAt).getDay()).toBe(3);

    const moved = await call("ana", `/api/folders/${folderId}`, {
      method: "PATCH", body: JSON.stringify({ schedule: "daily", scheduleTime: "22:45" }),
    });
    const afterMove = (await moved.json() as { folder: { nextRunAt: string } }).folder;
    expect(new Date(afterMove.nextRunAt).getHours()).toBe(22);
    expect(new Date(afterMove.nextRunAt).getMinutes()).toBe(45);

    const cancelled = await call("ana", `/api/folders/${folderId}`, {
      method: "PATCH", body: JSON.stringify({ schedule: "none" }),
    });
    expect((await cancelled.json() as { folder: { nextRunAt: string | null } }).folder.nextRunAt).toBeNull();

    const badTime = await call("ana", `/api/folders/${folderId}`, {
      method: "PATCH", body: JSON.stringify({ scheduleTime: "25:99" }),
    });
    expect(badTime.status).toBe(400);
  });

  it("troca a regra de cópia mantida e a revisão reflete sem varrer de novo", async () => {
    const scan = await call("ana", `/api/folders/${folderId}/scan`, { method: "POST", body: "{}" });
    scanId = (await scan.json() as { scan: { id: string } }).scan.id;
    const read = async () => (await (await call("ana", `/api/scans/${scanId}`)).json() as {
      groups: { id: string; files: { path: string; keep: number }[] }[];
    }).groups;
    let groups = await read();
    groupId = groups[0]?.id ?? "";
    expect(groups[0]?.files.find((f) => f.keep === 1)?.path).toContain("planilha-copia.bin");

    await call("ana", `/api/folders/${folderId}`, { method: "PATCH", body: JSON.stringify({ rule: "oldest" }) });
    groups = await read();
    expect(groups[0]?.files.find((f) => f.keep === 1)?.path).toContain("=planilha.bin");

    await call("ana", `/api/folders/${folderId}`, {
      method: "PATCH", body: JSON.stringify({ rule: "preferred", preferredPath: join(filesDir, "b") }),
    });
    groups = await read();
    expect(groups[0]?.files.find((f) => f.keep === 1)?.path).toContain("planilha-copia.bin");
  });

  it("exporta CSV neutralizando fórmulas e backup sem segredos", async () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("a,b")).toBe("\"a,b\"");
    const groupsRes = await call("ana", `/api/export/groups.csv?scan=${scanId}`);
    expect(groupsRes.status).toBe(200);
    expect(groupsRes.headers.get("content-disposition")).toContain("attachment");
    const csv = await groupsRes.text();
    expect(csv.split("\r\n")[0]).toBe("sha256,size_bytes,copies,wasted_bytes,path,modified_at,status");
    expect(csv).toContain("/a/=planilha.bin");
    expect(csv).toContain("kept");

    const report = await (await call("ana", "/api/export/report.csv")).text();
    expect(report.split("\r\n")[0]).toContain("wasted_bytes");
    expect(report.split("\r\n").length).toBeGreaterThan(2);

    const backupText = await (await call("ana", "/api/export/backup.json")).text();
    const backup = JSON.parse(backupText) as { format: string; folders: unknown[] };
    expect(backup.format).toBe("talvo-backup-1");
    expect(backup.folders).toHaveLength(1);
    expect(backupText).not.toMatch(/scrypt|password|token|talvo_session|financeiro@empresa/i);

    expect((await call("beto", `/api/export/groups.csv?scan=${scanId}`)).status).toBe(404);
    expect((await app.request("/api/export/backup.json")).status).toBe(401);
  });

  it("quarentena tira o grupo da revisão ativa e a restauração devolve o arquivo", async () => {
    const quar = await call("ana", `/api/scans/${scanId}/quarantine`, {
      method: "POST", body: JSON.stringify({ groupIds: [groupId] }),
    });
    expect(quar.status).toBe(201);
    const afterQ = await (await call("ana", "/api/report")).json() as {
      totals: { wasted: number; found: number; quarantinedBytes: number; quarantinedItems: number };
    };
    expect(afterQ.totals.found).toBe(200_000);
    expect(afterQ.totals.wasted).toBe(0);
    expect(afterQ.totals.quarantinedBytes).toBe(200_000);

    const items = await (await call("ana", "/api/quarantine")).json() as { items: { id: string }[] };
    const restored = await call("ana", `/api/quarantine/${items.items[0]?.id}/restore`, { method: "POST", body: "{}" });
    expect(restored.status).toBe(200);
    expect(existsSync(join(filesDir, "a", "=planilha.bin"))).toBe(true);
    const afterR = await (await call("ana", "/api/report")).json() as { totals: { wasted: number; quarantinedBytes: number } };
    expect(afterR.totals.wasted).toBe(200_000);
    expect(afterR.totals.quarantinedBytes).toBe(0);
  });

  it("cancela cobrança pendente preservando o valor já pago e é idempotente no webhook", async () => {
    const inv = (await (await call("ana", "/api/invoices", { method: "POST", body: "{}" })).json() as { invoice: { id: string } }).invoice;
    const pay = async (amountCents: number) => (await (await call("ana", `/api/invoices/${inv.id}/pay`, {
      method: "POST", body: JSON.stringify({ provider: "pix", amountCents, installments: 1 }),
    })).json() as { payment: { id: string } }).payment;
    const first = await pay(5000);
    const second = await pay(4000);

    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fluxo";
    const send = async (eventId: string, paymentId: string) => {
      const payload = JSON.stringify({
        id: eventId, type: "checkout.session.completed",
        data: { object: { metadata: { payment_id: paymentId } } },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", "whsec_fluxo").update(`${ts}.${payload}`).digest("hex");
      return app.request("/api/webhooks/stripe", {
        method: "POST", body: payload, headers: { "stripe-signature": `t=${ts},v1=${sig}` },
      });
    };
    expect((await send("evt_a", first.id)).status).toBe(200);
    expect((await send("evt_a", first.id)).status).toBe(200);
    const balance = async () => (await (await call("ana", "/api/invoices")).json() as {
      invoices: { id: string; paidCents: number; balanceCents: number }[];
    }).invoices.find((i) => i.id === inv.id);
    expect((await balance())?.paidCents).toBe(5000);

    const paidCancel = await call("ana", `/api/payments/${first.id}/cancel`, { method: "POST", body: "{}" });
    expect(paidCancel.status).toBe(409);
    const ok = await call("ana", `/api/payments/${second.id}/cancel`, { method: "POST", body: "{}" });
    expect(ok.status).toBe(200);
    expect((await call("ana", `/api/payments/${second.id}/cancel`, { method: "POST", body: "{}" })).status).toBe(409);
    expect((await balance())?.paidCents).toBe(5000);
    expect((await balance())?.balanceCents).toBe(9900);

    expect((await call("beto", `/api/payments/${second.id}/cancel`, { method: "POST", body: "{}" })).status).toBe(404);
  });

  it("isola outra empresa e exige sessão", async () => {
    expect((await call("beto", `/api/scans/${scanId}`)).status).toBe(404);
    expect((await call("beto", `/api/folders/${folderId}`, { method: "PATCH", body: JSON.stringify({ label: "x" }) })).status).toBe(404);
    expect((await call("beto", `/api/folders/${folderId}`, { method: "DELETE" })).status).toBe(404);
    expect((await call("beto", `/api/folders/${folderId}/scan`, { method: "POST", body: "{}" })).status).toBe(404);
    const folders = await (await call("beto", "/api/folders")).json() as { folders: unknown[] };
    expect(folders.folders).toHaveLength(0);
    const quar = await (await call("beto", "/api/quarantine")).json() as { items: unknown[] };
    expect(quar.items).toHaveLength(0);
    const invs = await (await call("beto", "/api/invoices")).json() as { invoices: unknown[] };
    expect(invs.invoices).toHaveLength(0);
    expect((await call("beto", `/api/scans/${scanId}/quarantine`, {
      method: "POST", body: JSON.stringify({ groupIds: [groupId] }),
    })).status).toBe(404);
    for (const path of ["/api/folders", "/api/scans", "/api/quarantine", "/api/report", "/api/invoices"]) {
      expect((await app.request(path)).status).toBe(401);
    }
  });

  it("sair encerra a sessão e entrar de novo recupera os dados", async () => {
    await call("ana", "/api/auth/logout", { method: "POST", body: "{}" });
    expect((await call("ana", "/api/folders")).status).toBe(401);
    const login = await app.request("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ana@empresa.example", password: "senha-forte-1" }),
    });
    expect(login.status).toBe(200);
    jar.ana = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const folders = await (await call("ana", "/api/folders")).json() as { folders: { id: string }[] };
    expect(folders.folders[0]?.id).toBe(folderId);
  });
});
