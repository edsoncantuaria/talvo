import type { Company, Db, Invoice, Payment } from "./db.js";
import { HttpError, id, nowIso, pixCode } from "./util.js";

export type FetchFn = typeof fetch;

export interface PaymentEnv {
  pixKey?: string; pixCity?: string;
  stripeSecretKey?: string; mercadoPagoToken?: string; appUrl?: string;
}

export function paymentEnvFromProcess(): PaymentEnv {
  return {
    pixKey: process.env.PIX_KEY, pixCity: process.env.PIX_CITY,
    stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    mercadoPagoToken: process.env.MERCADOPAGO_ACCESS_TOKEN,
    appUrl: process.env.APP_URL,
  };
}

export async function createPayment(
  db: Db, company: Company, invoice: Invoice, provider: string,
  amountCents: number, installments: number, env: PaymentEnv, fetchFn: FetchFn,
): Promise<Payment> {
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    throw new HttpError(400, "Parcelamento de 1 a 12 vezes.");
  }
  const balance = invoice.totalCents - invoice.paidCents;
  if (balance <= 0) throw new HttpError(409, "Esta fatura já está quitada.");
  if (!Number.isInteger(amountCents) || amountCents < 100 || amountCents > balance) {
    throw new HttpError(400, "O valor precisa ser de pelo menos R$ 1,00 e no máximo o saldo da fatura. Pagar uma parte agora é permitido.");
  }
  const payment: Payment = {
    id: id("pay"), invoiceId: invoice.id, companyId: company.id, provider,
    amountCents, installments, status: "pendente", checkoutUrl: "", pixCode: "",
    externalId: "", createdAt: nowIso(),
  };
  if (provider === "pix") {
    if (!env.pixKey) throw new HttpError(503, "Pix ainda não configurado: defina PIX_KEY no servidor.");
    payment.pixCode = pixCode(env.pixKey, company.name, env.pixCity ?? "SAO PAULO", amountCents, payment.id);
  } else if (provider === "stripe") {
    if (!env.stripeSecretKey) throw new HttpError(503, "Stripe ainda não configurado: defina STRIPE_SECRET_KEY no servidor.");
    const base = env.appUrl ?? "http://localhost:4173";
    const form = new URLSearchParams({
      mode: "payment",
      success_url: `${base}/?pagamento=ok`,
      cancel_url: `${base}/?pagamento=cancelado`,
      "line_items[0][price_data][currency]": invoice.currency.toLowerCase(),
      "line_items[0][price_data][product_data][name]": `Talvo — ${invoice.description}`,
      "line_items[0][price_data][unit_amount]": String(amountCents),
      "line_items[0][quantity]": "1",
      "metadata[payment_id]": payment.id,
      "metadata[invoice_id]": invoice.id,
    });
    if (installments > 1) form.set("payment_method_options[card][installments][enabled]", "true");
    const res = await fetchFn("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.stripeSecretKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!res.ok) throw new HttpError(502, "A Stripe recusou a criação da cobrança. Confira a chave configurada.");
    const data = (await res.json()) as { id?: string; url?: string };
    payment.externalId = data.id ?? ""; payment.checkoutUrl = data.url ?? "";
  } else if (provider === "mercadopago") {
    if (!env.mercadoPagoToken) throw new HttpError(503, "Mercado Pago ainda não configurado: defina MERCADOPAGO_ACCESS_TOKEN no servidor.");
    const res = await fetchFn("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.mercadoPagoToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ title: `Talvo — ${invoice.description}`, quantity: 1, currency_id: invoice.currency, unit_price: amountCents / 100 }],
        payment_methods: { installments },
        external_reference: payment.id,
        metadata: { payment_id: payment.id, invoice_id: invoice.id },
      }),
    });
    if (!res.ok) throw new HttpError(502, "O Mercado Pago recusou a criação da cobrança. Confira o token configurado.");
    const data = (await res.json()) as { id?: string; init_point?: string };
    payment.externalId = data.id ?? ""; payment.checkoutUrl = data.init_point ?? "";
  } else {
    throw new HttpError(400, "Forma de cobrança desconhecida.");
  }
  db.run(
    "INSERT INTO payments (id, invoice_id, company_id, provider, amount_cents, installments, status, checkout_url, pix_code, external_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    payment.id, payment.invoiceId, payment.companyId, payment.provider, payment.amountCents,
    payment.installments, payment.status, payment.checkoutUrl, payment.pixCode,
    payment.externalId, payment.createdAt,
  );
  return payment;
}

export function markPaymentPaid(db: Db, paymentId: string): boolean {
  const payment = db.get<Payment>(
    "SELECT id, invoice_id AS invoiceId, company_id AS companyId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, external_id AS externalId, created_at AS createdAt FROM payments WHERE id = ?",
    paymentId,
  );
  if (!payment || payment.status === "pago") return false;
  // Cobrança cancelada localmente que o provedor confirma depois continua valendo:
  // dinheiro recebido nunca é descartado.
  db.tx(() => {
    db.run("UPDATE payments SET status = 'pago' WHERE id = ?", payment.id);
    db.run("UPDATE invoices SET paid_cents = paid_cents + ? WHERE id = ?", payment.amountCents, payment.invoiceId);
  });
  return true;
}

export function recordWebhook(db: Db, provider: string, eventId: string): boolean {
  const existing = db.get<{ id: string }>("SELECT id FROM webhook_events WHERE provider = ? AND event_id = ?", provider, eventId);
  if (existing) return false;
  db.run("INSERT INTO webhook_events (id, provider, event_id, created_at) VALUES (?, ?, ?, ?)", id("whk"), provider, eventId, nowIso());
  return true;
}

/** Cancels a pending charge locally. Paid charges are immutable: the amount
    already received stays on the invoice. */
export function cancelPayment(db: Db, companyId: string, paymentId: string): Payment {
  const payment = db.get<Payment>(
    "SELECT id, invoice_id AS invoiceId, company_id AS companyId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, external_id AS externalId, created_at AS createdAt FROM payments WHERE id = ? AND company_id = ?",
    paymentId, companyId,
  );
  if (!payment) throw new HttpError(404, "Cobrança não encontrada.");
  if (payment.status === "pago") {
    throw new HttpError(409, "Esta cobrança já foi paga e fica registrada na fatura. Só cobranças pendentes podem ser canceladas.");
  }
  if (payment.status === "cancelado") throw new HttpError(409, "Esta cobrança já foi cancelada.");
  db.run("UPDATE payments SET status = 'cancelado' WHERE id = ?", payment.id);
  return { ...payment, status: "cancelado" };
}
