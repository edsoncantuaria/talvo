import type { Hono } from "hono";
import { z } from "zod";
import type { RouteCtx } from "./context.js";
import type { Invoice } from "./db.js";
import { cancelPayment, createPayment, markPaymentPaid, paymentEnvFromProcess, recordWebhook } from "./payments.js";
import { HttpError, id, nowIso, verifyMpSignature, verifyStripeSignature } from "./util.js";

const PLAN_PRICE_CENTS = 14900;
const INVOICE_COLS = `id, company_id AS companyId, code, description,
  total_cents AS totalCents, paid_cents AS paidCents, currency,
  created_at AS createdAt`;

/** Plan invoices, partial payments, charge cancellation and signed webhooks. */
export function registerBillingRoutes(app: Hono, { db, deps, sessionUser, companyOf }: RouteCtx): void {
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
}
