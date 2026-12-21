import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { serveStatic } from "@hono/node-server/serve-static";
import { z } from "zod";
import type { Company, Db, Folder, Invoice, QuarantineItem, Scan, User } from "./db.js";
import { allowedRoots, nextRun, quarantineGroups, reapplyRule, resolveAuthorized, restoreItem, runScan } from "./engine.js";
import type { Mailer } from "./mail.js";
import { accountBackup, groupsCsv, reportCsv } from "./exports.js";
import { cancelPayment, createPayment, markPaymentPaid, paymentEnvFromProcess, recordWebhook } from "./payments.js";
import type { PaymentEnv } from "./payments.js";
import {
  HttpError, RateLimiter, hashPassword, id, nowIso, sha256, token,
  verifyMpSignature, verifyPassword, verifyStripeSignature,
} from "./util.js";

export interface AppDeps {
  db: Db;
  mailer: Mailer;
  paymentEnv?: PaymentEnv;
  fetchFn?: typeof fetch;
}

const PLAN_PRICE_CENTS = 14900;
const limiter = new RateLimiter(20, 15 * 60 * 1000);

const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  companyName: z.string().min(2).max(160),
});
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const folderSchema = z.object({
  label: z.string().min(1).max(120),
  path: z.string().min(1).max(1000),
  rule: z.enum(["newest", "oldest", "preferred"]).default("newest"),
  preferredPath: z.string().max(1000).default(""),
  schedule: z.enum(["none", "daily", "weekly"]).default("none"),
  scheduleTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).default("03:00"),
  scheduleDay: z.number().int().min(0).max(6).default(1),
  minSize: z.number().int().min(0).max(1_000_000_000_000).default(0),
});

const FOLDER_COLS = `id, company_id AS companyId, label, path, rule,
  preferred_path AS preferredPath, schedule, schedule_time AS scheduleTime,
  schedule_day AS scheduleDay, next_run_at AS nextRunAt, min_size AS minSize, created_at AS createdAt`;
const SCAN_COLS = `id, company_id AS companyId, folder_id AS folderId,
  trigger_kind AS triggerKind, status, scanned, groups_count AS groupsCount,
  wasted_bytes AS wastedBytes, errors, started_at AS startedAt,
  finished_at AS finishedAt`;
const INVOICE_COLS = `id, company_id AS companyId, code, description,
  total_cents AS totalCents, paid_cents AS paidCents, currency,
  created_at AS createdAt`;

export function createApp(deps: AppDeps): Hono {
  const { db, mailer } = deps;
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400);
    if (err instanceof z.ZodError) {
      return c.json({ error: "Confira os campos: algo está faltando ou fora do formato." }, 400);
    }
    return c.json({ error: "Algo falhou no servidor. Tente de novo." }, 500);
  });

  function sessionUser(c: { req: { header: (n: string) => string | undefined } }): User {
    const cookie = getCookie(c as never, "talvo_session");
    if (!cookie) throw new HttpError(401, "Entre na sua conta para continuar.");
    const row = db.get<{ userId: string; expiresAt: string }>(
      "SELECT user_id AS userId, expires_at AS expiresAt FROM sessions WHERE id = ?",
      sha256(cookie),
    );
    if (!row || row.expiresAt < nowIso()) throw new HttpError(401, "Sua sessão expirou. Entre de novo.");
    const user = db.get<User>(
      "SELECT id, name, email, password_hash AS passwordHash, created_at AS createdAt FROM users WHERE id = ?",
      row.userId,
    );
    if (!user) throw new HttpError(401, "Entre na sua conta para continuar.");
    return user;
  }

  function companyOf(user: User): Company {
    const company = db.get<Company>(
      "SELECT id, owner_id AS ownerId, name, logo, plan, created_at AS createdAt FROM companies WHERE owner_id = ?",
      user.id,
    );
    if (!company) throw new HttpError(404, "Empresa não encontrada para esta conta.");
    return company;
  }

  function isHttps(c: { req: { header: (n: string) => string | undefined } }): boolean {
    return (process.env.APP_URL ?? "").startsWith("https://") ||
      c.req.header("x-forwarded-proto") === "https";
  }

  function startSession(c: never, userId: string): void {
    const raw = token("ses");
    const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    db.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
      sha256(raw), userId, expires.toISOString());
    setCookie(c, "talvo_session", raw, {
      httpOnly: true, sameSite: "Lax", path: "/", expires, secure: isHttps(c),
    });
  }

  function guardRate(c: { req: { header: (n: string) => string | undefined } }): void {
    const key = c.req.header("x-forwarded-for") ?? "local";
    if (!limiter.check(key)) throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos.");
  }

  app.get("/api/health", (c) => c.json({ ok: true, service: "talvo" }));

  app.post("/api/auth/register", async (c) => {
    guardRate(c);
    const body = registerSchema.parse(await c.req.json());
    const email = body.email.toLowerCase();
    if (db.get("SELECT id FROM users WHERE email = ?", email)) {
      throw new HttpError(409, "Já existe uma conta com este e-mail. Entre com ela.");
    }
    const user: User = {
      id: id("usr"), name: body.name, email,
      passwordHash: hashPassword(body.password), createdAt: nowIso(),
    };
    const company: Company = {
      id: id("cmp"), ownerId: user.id, name: body.companyName, logo: "",
      plan: "empresa", createdAt: nowIso(),
    };
    db.tx(() => {
      db.run("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
        user.id, user.name, user.email, user.passwordHash, user.createdAt);
      db.run("INSERT INTO companies (id, owner_id, name, logo, plan, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        company.id, company.ownerId, company.name, company.logo, company.plan, company.createdAt);
    });
    startSession(c as never, user.id);
    return c.json({ user: { id: user.id, name: user.name, email: user.email }, company }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    guardRate(c);
    const body = loginSchema.parse(await c.req.json());
    const user = db.get<User>(
      "SELECT id, name, email, password_hash AS passwordHash, created_at AS createdAt FROM users WHERE email = ?",
      body.email.toLowerCase(),
    );
    if (!user || !verifyPassword(body.password, user.passwordHash)) {
      throw new HttpError(401, "E-mail ou senha não conferem.");
    }
    startSession(c as never, user.id);
    return c.json({ user: { id: user.id, name: user.name, email: user.email }, company: companyOf(user) });
  });

  app.post("/api/auth/logout", (c) => {
    const cookie = getCookie(c, "talvo_session");
    if (cookie) db.run("DELETE FROM sessions WHERE id = ?", sha256(cookie));
    deleteCookie(c, "talvo_session", { path: "/" });
    return c.json({ ok: true });
  });

  app.get("/api/auth/me", (c) => {
    try {
      const user = sessionUser(c);
      return c.json({ user: { id: user.id, name: user.name, email: user.email }, company: companyOf(user) });
    } catch {
      return c.json({ user: null, company: null });
    }
  });

  app.post("/api/auth/forgot", async (c) => {
    guardRate(c);
    const body = z.object({ email: z.string().email() }).parse(await c.req.json());
    const user = db.get<User>(
      "SELECT id, name, email, password_hash AS passwordHash, created_at AS createdAt FROM users WHERE email = ?",
      body.email.toLowerCase(),
    );
    if (user) {
      const raw = token("rst");
      db.run("INSERT INTO reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
        id("rst"), user.id, sha256(raw),
        new Date(Date.now() + 3600 * 1000).toISOString());
      const base = process.env.APP_URL ?? "http://localhost:4173";
      await mailer.send(user.email, "Talvo — redefinir senha",
        `Olá, ${user.name}. Para redefinir a sua senha na Talvo, abra ${base}/?reset=${raw} em até 1 hora. Se não foi você, ignore este e-mail.`);
    }
    return c.json({ ok: true, message: "Se o e-mail tiver conta, o link de redefinição será enviado." });
  });

  app.post("/api/auth/reset", async (c) => {
    const body = z.object({ token: z.string().min(10), password: z.string().min(8).max(200) })
      .parse(await c.req.json());
    const row = db.get<{ id: string; userId: string; expiresAt: string; usedAt: string | null }>(
      "SELECT id, user_id AS userId, expires_at AS expiresAt, used_at AS usedAt FROM reset_tokens WHERE token_hash = ?",
      sha256(body.token),
    );
    if (!row || row.usedAt || row.expiresAt < nowIso()) {
      throw new HttpError(400, "Este link expirou ou já foi usado. Peça um novo.");
    }
    db.tx(() => {
      db.run("UPDATE users SET password_hash = ? WHERE id = ?", hashPassword(body.password), row.userId);
      db.run("UPDATE reset_tokens SET used_at = ? WHERE id = ?", nowIso(), row.id);
      db.run("DELETE FROM sessions WHERE user_id = ?", row.userId);
    });
    return c.json({ ok: true });
  });

  app.patch("/api/company", async (c) => {
    const company = companyOf(sessionUser(c));
    const body = z.object({
      name: z.string().min(2).max(160).optional(),
      logo: z.string().max(900_000).optional(),
    }).parse(await c.req.json());
    if (body.logo !== undefined && body.logo !== "" &&
        !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(body.logo)) {
      throw new HttpError(400, "A logo precisa ser imagem PNG, JPEG, WebP ou SVG.");
    }
    db.run("UPDATE companies SET name = ?, logo = ? WHERE id = ?",
      body.name ?? company.name, body.logo ?? company.logo, company.id);
    return c.json({ company: companyOf(sessionUser(c)) });
  });

  app.get("/api/folders", (c) => {
    const company = companyOf(sessionUser(c));
    return c.json({
      folders: db.all<Folder>(
        `SELECT ${FOLDER_COLS} FROM folders WHERE company_id = ? ORDER BY created_at`,
        company.id,
      ),
    });
  });

  app.post("/api/folders", async (c) => {
    const company = companyOf(sessionUser(c));
    const body = folderSchema.parse(await c.req.json());
    const path = resolveAuthorized(body.path);
    const preferred = body.preferredPath ? resolveAuthorized(body.preferredPath) : "";
    const folder: Folder = {
      id: id("fld"), companyId: company.id, label: body.label, path,
      rule: body.rule, preferredPath: preferred, schedule: body.schedule,
      scheduleTime: body.scheduleTime, scheduleDay: body.scheduleDay,
      nextRunAt: nextRun(body.schedule, body.scheduleTime, new Date(), body.scheduleDay),
      minSize: body.minSize, createdAt: nowIso(),
    };
    db.run(
      `INSERT INTO folders (id, company_id, label, path, rule, preferred_path,
         schedule, schedule_time, schedule_day, next_run_at, min_size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      folder.id, folder.companyId, folder.label, folder.path, folder.rule,
      folder.preferredPath, folder.schedule, folder.scheduleTime, folder.scheduleDay,
      folder.nextRunAt, folder.minSize, folder.createdAt,
    );
    return c.json({ folder }, 201);
  });

  function ownFolder(company: Company, folderId: string): Folder {
    const folder = db.get<Folder>(
      `SELECT ${FOLDER_COLS} FROM folders WHERE id = ? AND company_id = ?`,
      folderId, company.id,
    );
    if (!folder) throw new HttpError(404, "Pasta não encontrada.");
    return folder;
  }

  app.patch("/api/folders/:id", async (c) => {
    const company = companyOf(sessionUser(c));
    const folder = ownFolder(company, c.req.param("id"));
    const body = folderSchema.partial().parse(await c.req.json());
    const merged = {
      label: body.label ?? folder.label,
      path: body.path ? resolveAuthorized(body.path) : folder.path,
      rule: body.rule ?? folder.rule,
      preferredPath: body.preferredPath !== undefined
        ? (body.preferredPath ? resolveAuthorized(body.preferredPath) : "")
        : folder.preferredPath,
      schedule: body.schedule ?? folder.schedule,
      scheduleTime: body.scheduleTime ?? folder.scheduleTime,
      scheduleDay: body.scheduleDay ?? folder.scheduleDay,
      minSize: body.minSize ?? folder.minSize,
    };
    db.run(
      `UPDATE folders SET label = ?, path = ?, rule = ?, preferred_path = ?,
         schedule = ?, schedule_time = ?, schedule_day = ?, next_run_at = ?, min_size = ?
       WHERE id = ?`,
      merged.label, merged.path, merged.rule, merged.preferredPath,
      merged.schedule, merged.scheduleTime, merged.scheduleDay,
      nextRun(merged.schedule, merged.scheduleTime, new Date(), merged.scheduleDay),
      merged.minSize, folder.id,
    );
    const updated = ownFolder(company, folder.id);
    if (merged.rule !== folder.rule || merged.preferredPath !== folder.preferredPath) {
      reapplyRule(db, updated);
    }
    return c.json({ folder: updated });
  });

  app.delete("/api/folders/:id", (c) => {
    const company = companyOf(sessionUser(c));
    ownFolder(company, c.req.param("id"));
    db.run("DELETE FROM folders WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  });

  app.post("/api/folders/:id/scan", async (c) => {
    const company = companyOf(sessionUser(c));
    const folder = ownFolder(company, c.req.param("id"));
    const scan = await runScan(db, folder, "manual");
    return c.json({ scan }, 201);
  });

  app.get("/api/scans", (c) => {
    const company = companyOf(sessionUser(c));
    return c.json({
      scans: db.all<Scan & { folderLabel: string }>(
        `SELECT ${SCAN_COLS.split(",").map((s) => `scans.${s.trim()}`).join(", ")},
           folders.label AS folderLabel
         FROM scans JOIN folders ON folders.id = scans.folder_id
         WHERE scans.company_id = ? ORDER BY scans.started_at DESC LIMIT 100`,
        company.id,
      ),
    });
  });

  app.get("/api/scans/:id", (c) => {
    const company = companyOf(sessionUser(c));
    const scan = db.get<Scan>(
      `SELECT ${SCAN_COLS} FROM scans WHERE id = ? AND company_id = ?`,
      c.req.param("id"), company.id,
    );
    if (!scan) throw new HttpError(404, "Varredura não encontrada.");
    const groups = db.all<{ id: string; size: number; sha256: string; copies: number; wastedBytes: number }>(
      "SELECT id, size, sha256, copies, wasted_bytes AS wastedBytes FROM dup_groups WHERE scan_id = ? ORDER BY wasted_bytes DESC",
      scan.id,
    ).map((g) => ({
      ...g,
      files: db.all(
        "SELECT id, path, mtime, keep, quarantined FROM dup_files WHERE group_id = ? ORDER BY keep DESC, path",
        g.id,
      ),
    }));
    return c.json({ scan, groups });
  });

  app.post("/api/scans/:id/quarantine", async (c) => {
    const company = companyOf(sessionUser(c));
    const body = z.object({ groupIds: z.array(z.string()).min(1).max(500) })
      .parse(await c.req.json());
    const items = quarantineGroups(db, company.id, c.req.param("id"), body.groupIds);
    return c.json({
      items, movedBytes: items.reduce((sum, i) => sum + i.size, 0),
    }, 201);
  });

  app.get("/api/quarantine", (c) => {
    const company = companyOf(sessionUser(c));
    return c.json({
      items: db.all<QuarantineItem>(
        `SELECT id, company_id AS companyId, scan_id AS scanId,
           original_path AS originalPath, quarantine_path AS quarantinePath,
           size, sha256, status, created_at AS createdAt,
           restored_at AS restoredAt
         FROM quarantine_items WHERE company_id = ? ORDER BY created_at DESC LIMIT 200`,
        company.id,
      ),
    });
  });

  app.post("/api/quarantine/:id/restore", (c) => {
    const company = companyOf(sessionUser(c));
    return c.json({ item: restoreItem(db, company.id, c.req.param("id")) });
  });

  app.get("/api/roots", (c) => {
    sessionUser(c);
    return c.json({ roots: allowedRoots() });
  });

  app.get("/api/report", (c) => {
    const company = companyOf(sessionUser(c));
    const latest = `SELECT s.id FROM scans s JOIN folders f ON f.id = s.folder_id
      WHERE s.company_id = ? AND s.status = 'done' AND s.started_at =
        (SELECT MAX(x.started_at) FROM scans x WHERE x.folder_id = s.folder_id AND x.status = 'done')`;
    const totals = db.get<{
      scans: number; found: number; wasted: number;
      quarantinedBytes: number; quarantinedItems: number;
    }>(
      `SELECT (SELECT COUNT(*) FROM scans WHERE company_id = ? AND status = 'done') AS scans,
         COALESCE((SELECT SUM(wasted_bytes) FROM scans WHERE id IN (${latest})), 0) AS found,
         COALESCE((SELECT SUM(g.size) FROM dup_groups g JOIN dup_files f ON f.group_id = g.id
           WHERE g.scan_id IN (${latest}) AND f.keep = 0 AND f.quarantined = 0), 0) AS wasted,
         COALESCE((SELECT SUM(size) FROM quarantine_items
           WHERE company_id = ? AND status = 'quarantined'), 0) AS quarantinedBytes,
         (SELECT COUNT(*) FROM quarantine_items
           WHERE company_id = ? AND status = 'quarantined') AS quarantinedItems`,
      company.id, company.id, company.id, company.id, company.id,
    );
    const history = db.all(
      `SELECT scans.id, scans.started_at AS startedAt, scans.groups_count AS groupsCount,
         scans.wasted_bytes AS wastedBytes, scans.scanned, scans.trigger_kind AS triggerKind,
         folders.label AS folderLabel
       FROM scans JOIN folders ON folders.id = scans.folder_id
       WHERE scans.company_id = ? AND scans.status = 'done'
       ORDER BY scans.started_at DESC LIMIT 30`,
      company.id,
    );
    return c.json({ totals, history });
  });

  function download(c: { header: (n: string, v: string) => void }, name: string, type: string): void {
    c.header("Content-Type", `${type}; charset=utf-8`);
    c.header("Content-Disposition", `attachment; filename="${name}"`);
  }

  app.get("/api/export/groups.csv", (c) => {
    const company = companyOf(sessionUser(c));
    const csv = groupsCsv(db, company.id, c.req.query("scan") ?? "");
    if (csv === null) throw new HttpError(404, "Varredura não encontrada.");
    download(c, "talvo-grupos.csv", "text/csv");
    return c.body(csv);
  });

  app.get("/api/export/report.csv", (c) => {
    const company = companyOf(sessionUser(c));
    download(c, "talvo-economia.csv", "text/csv");
    return c.body(reportCsv(db, company.id));
  });

  app.get("/api/export/backup.json", (c) => {
    const user = sessionUser(c);
    const company = companyOf(user);
    download(c, "talvo-backup.json", "application/json");
    return c.body(JSON.stringify(accountBackup(db, company.id, user.email), null, 2));
  });

  app.get("/api/invoices", (c) => {
    const company = companyOf(sessionUser(c));
    const invoices = db.all<Invoice>(
      `SELECT ${INVOICE_COLS} FROM invoices WHERE company_id = ? ORDER BY created_at DESC`,
      company.id,
    ).map((inv) => ({
      ...inv,
      balanceCents: inv.totalCents - inv.paidCents,
      payments: db.all(
        `SELECT id, provider, amount_cents AS amountCents, installments, status,
           checkout_url AS checkoutUrl, pix_code AS pixCode, created_at AS createdAt
         FROM payments WHERE invoice_id = ? ORDER BY created_at DESC`,
        inv.id,
      ),
    }));
    return c.json({ invoices, planPriceCents: PLAN_PRICE_CENTS });
  });

  app.post("/api/invoices", (c) => {
    const company = companyOf(sessionUser(c));
    const invoice: Invoice = {
      id: id("inv"), companyId: company.id,
      code: `TALVO-${new Date().toISOString().slice(0, 7)}`,
      description: "Plano Empresa — varreduras agendadas e quarentena",
      totalCents: PLAN_PRICE_CENTS, paidCents: 0, currency: "BRL",
      createdAt: nowIso(),
    };
    db.run(
      `INSERT INTO invoices (id, company_id, code, description, total_cents,
         paid_cents, currency, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      invoice.id, invoice.companyId, invoice.code, invoice.description,
      invoice.totalCents, invoice.paidCents, invoice.currency, invoice.createdAt,
    );
    return c.json({ invoice }, 201);
  });

  app.post("/api/invoices/:id/pay", async (c) => {
    const company = companyOf(sessionUser(c));
    const invoice = db.get<Invoice>(
      `SELECT ${INVOICE_COLS} FROM invoices WHERE id = ? AND company_id = ?`,
      c.req.param("id"), company.id,
    );
    if (!invoice) throw new HttpError(404, "Fatura não encontrada.");
    const body = z.object({
      provider: z.enum(["pix", "stripe", "mercadopago"]),
      amountCents: z.number().int().positive(),
      installments: z.number().int().min(1).max(12).default(1),
    }).parse(await c.req.json());
    const payment = await createPayment(
      db, company, invoice, body.provider, body.amountCents, body.installments,
      deps.paymentEnv ?? paymentEnvFromProcess(), deps.fetchFn ?? fetch,
    );
    return c.json({ payment }, 201);
  });

  app.post("/api/payments/:id/cancel", (c) => {
    const company = companyOf(sessionUser(c));
    return c.json({ payment: cancelPayment(db, company.id, c.req.param("id")) });
  });

  app.post("/api/webhooks/stripe", async (c) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, "Webhook Stripe não configurado.");
    const payload = await c.req.text();
    if (!verifyStripeSignature(payload, c.req.header("stripe-signature") ?? "", secret)) {
      throw new HttpError(401, "Assinatura inválida.");
    }
    const event = JSON.parse(payload) as {
      id?: string; type?: string;
      data?: { object?: { metadata?: { payment_id?: string } } };
    };
    if (event.id && recordWebhook(db, "stripe", event.id) &&
        event.type === "checkout.session.completed") {
      const paymentId = event.data?.object?.metadata?.payment_id;
      if (paymentId) markPaymentPaid(db, paymentId);
    }
    return c.json({ received: true });
  });

  app.post("/api/webhooks/mercadopago", async (c) => {
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, "Webhook Mercado Pago não configurado.");
    const body = await c.req.json().catch(() => ({})) as {
      id?: number | string; type?: string; data?: { id?: string };
    };
    const dataId = String(body.data?.id ?? c.req.query("data.id") ?? "");
    const ok = verifyMpSignature(
      c.req.header("x-signature") ?? "", secret, dataId,
      c.req.header("x-request-id") ?? "",
    );
    if (!ok) throw new HttpError(401, "Assinatura inválida.");
    const eventId = String(body.id ?? dataId);
    if (recordWebhook(db, "mercadopago", eventId) && body.type === "payment" && dataId) {
      const payment = db.get<{ id: string }>(
        "SELECT id FROM payments WHERE external_id = ?", dataId,
      );
      if (payment) markPaymentPaid(db, payment.id);
    }
    return c.json({ received: true });
  });

  app.use("/*", serveStatic({ root: "./dist-web" }));
  app.get("/*", serveStatic({ path: "./dist-web/index.html" }));

  return app;
}
