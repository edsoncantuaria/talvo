import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface User { id: string; name: string; email: string; passwordHash: string; createdAt: string }
export interface Company { id: string; ownerId: string; name: string; logo: string; plan: string; createdAt: string }
export interface Folder {
  id: string; companyId: string; label: string; path: string;
  rule: string; preferredPath: string; schedule: string; scheduleTime: string; scheduleDay: number;
  nextRunAt: string | null; minSize: number; createdAt: string;
}
export interface Scan {
  id: string; companyId: string; folderId: string; triggerKind: string;
  status: string; scanned: number; groupsCount: number; wastedBytes: number;
  errors: number; startedAt: string; finishedAt: string | null;
}
export interface DupGroup { id: string; scanId: string; size: number; sha256: string; copies: number; wastedBytes: number }
export interface DupFile { id: string; groupId: string; path: string; mtime: number; keep: number; quarantined: number }
export interface QuarantineItem {
  id: string; companyId: string; scanId: string; originalPath: string;
  quarantinePath: string; size: number; sha256: string; status: string;
  createdAt: string; restoredAt: string | null;
}
export interface Invoice {
  id: string; companyId: string; code: string; description: string;
  totalCents: number; paidCents: number; currency: string; createdAt: string;
}
export interface Payment {
  id: string; invoiceId: string; companyId: string; provider: string;
  amountCents: number; installments: number; status: string;
  checkoutUrl: string; pixCode: string; externalId: string; createdAt: string;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS companies (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
  name TEXT NOT NULL, logo TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT 'empresa',
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reset_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
  token_hash TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE IF NOT EXISTS folders (id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
  label TEXT NOT NULL, path TEXT NOT NULL, rule TEXT NOT NULL DEFAULT 'newest',
  preferred_path TEXT NOT NULL DEFAULT '', schedule TEXT NOT NULL DEFAULT 'none',
  schedule_time TEXT NOT NULL DEFAULT '03:00', schedule_day INTEGER NOT NULL DEFAULT 1,
  next_run_at TEXT,
  min_size INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS scans (id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
  folder_id TEXT NOT NULL, trigger_kind TEXT NOT NULL, status TEXT NOT NULL,
  scanned INTEGER NOT NULL DEFAULT 0, groups_count INTEGER NOT NULL DEFAULT 0,
  wasted_bytes INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL, finished_at TEXT);
CREATE TABLE IF NOT EXISTS dup_groups (id TEXT PRIMARY KEY, scan_id TEXT NOT NULL,
  size INTEGER NOT NULL, sha256 TEXT NOT NULL, copies INTEGER NOT NULL,
  wasted_bytes INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dup_files (id TEXT PRIMARY KEY, group_id TEXT NOT NULL,
  path TEXT NOT NULL, mtime INTEGER NOT NULL, keep INTEGER NOT NULL DEFAULT 0,
  quarantined INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS quarantine_items (id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL, scan_id TEXT NOT NULL, original_path TEXT NOT NULL,
  quarantine_path TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'quarantined', created_at TEXT NOT NULL,
  restored_at TEXT);
CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
  code TEXT NOT NULL, description TEXT NOT NULL, total_cents INTEGER NOT NULL,
  paid_cents INTEGER NOT NULL DEFAULT 0, currency TEXT NOT NULL DEFAULT 'BRL',
  created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL,
  company_id TEXT NOT NULL, provider TEXT NOT NULL, amount_cents INTEGER NOT NULL,
  installments INTEGER NOT NULL, status TEXT NOT NULL,
  checkout_url TEXT NOT NULL DEFAULT '', pix_code TEXT NOT NULL DEFAULT '',
  external_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, provider TEXT NOT NULL,
  event_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(provider, event_id));
`;

type Row = Record<string, unknown>;

export class Db {
  private raw: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.raw = new DatabaseSync(path);
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.raw.exec(SCHEMA);
    this.migrate();
  }
  /** Adds columns introduced after the first release to existing databases. */
  private migrate(): void {
    const cols = this.raw.prepare("PRAGMA table_info(folders)").all() as { name: string }[];
    if (!cols.some((c) => c.name === "schedule_day")) {
      this.raw.exec("ALTER TABLE folders ADD COLUMN schedule_day INTEGER NOT NULL DEFAULT 1");
    }
  }
  run(sql: string, ...params: (string | number | null)[]): void {
    this.raw.prepare(sql).run(...params);
  }
  get<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
    return this.raw.prepare(sql).get(...params) as T | undefined;
  }
  all<T>(sql: string, ...params: (string | number | null)[]): T[] {
    return this.raw.prepare(sql).all(...params) as T[];
  }
  tx(fn: () => void): void {
    this.raw.exec("BEGIN");
    try { fn(); this.raw.exec("COMMIT"); }
    catch (err) { this.raw.exec("ROLLBACK"); throw err; }
  }
  close(): void { this.raw.close(); }
}

export type { Row };
