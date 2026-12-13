import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const nowIso = (): string => new Date().toISOString();
export const id = (prefix: string): string => `${prefix}_${randomBytes(9).toString("hex")}`;
export const token = (prefix: string): string => `${prefix}_${randomBytes(24).toString("base64url")}`;
export const sha256 = (value: string): string => createHash("sha256").update(value).digest("hex");

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const candidate = scryptSync(password, parts[1] ?? "", 64);
  const expected = Buffer.from(parts[2] ?? "", "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export function slugify(name: string): string {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return base || "loja";
}

export const money = (cents: number, currency = "BRL"): string =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(cents / 100);

function emv(field: string, value: string): string {
  return field + String(value.length).padStart(2, "0") + value;
}

function crc16(payload: string): string {
  let crc = 0xffff;
  for (const ch of payload) {
    crc ^= ch.charCodeAt(0) << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Código Pix copia-e-cola (BR Code / EMV) com valor e txid. */
export function pixCode(key: string, merchant: string, city: string, amountCents: number, txid: string): string {
  const gui = emv("00", "br.gov.bcb.pix") + emv("01", key);
  const clean = (s: string, max: number) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u0300-\u036f]/g, "").toUpperCase().slice(0, max) || "LOJA";
  const body = emv("00", "01") + emv("26", gui) + emv("52", "0000") + emv("53", "986")
    + emv("54", (amountCents / 100).toFixed(2)) + emv("58", "BR")
    + emv("59", clean(merchant, 25)) + emv("60", clean(city, 15))
    + emv("62", emv("05", txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "TALVO")) + "6304";
  return body + crc16(body);
}

export function verifyStripeSignature(payload: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => {
    const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${payload}`).digest("hex");
  const a = Buffer.from(expected); const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function verifyMpSignature(header: string, secret: string, dataId: string, requestId: string): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => {
    const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId};request-id:${requestId};ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected); const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number) {}
  check(key: string): boolean {
    const now = Date.now();
    const list = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    list.push(now);
    this.hits.set(key, list);
    return list.length <= this.limit;
  }
}
