import type { Db } from "./db.js";

/** Escapes one CSV cell; also neutralizes spreadsheet formula injection. */
export function csvCell(value: string | number | null): string {
  let text = value === null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function groupsCsv(db: Db, companyId: string, scanId: string): string | null {
  const scan = db.get<{ id: string }>("SELECT id FROM scans WHERE id = ? AND company_id = ?", scanId, companyId);
  if (!scan) return null;
  const rows = db.all<{
    sha256: string; size: number; copies: number; wasted: number;
    path: string; mtime: number; keep: number; quarantined: number;
  }>(
    `SELECT g.sha256, g.size, g.copies, g.wasted_bytes AS wasted, f.path, f.mtime, f.keep, f.quarantined
     FROM dup_groups g JOIN dup_files f ON f.group_id = g.id
     WHERE g.scan_id = ? ORDER BY g.wasted_bytes DESC, g.sha256, f.keep DESC, f.path`,
    scanId,
  );
  return toCsv(
    ["sha256", "size_bytes", "copies", "wasted_bytes", "path", "modified_at", "status"],
    rows.map((r) => [
      r.sha256, r.size, r.copies, r.wasted, r.path,
      new Date(r.mtime * 1000).toISOString(),
      r.keep === 1 ? "kept" : r.quarantined === 1 ? "quarantined" : "duplicate",
    ]),
  );
}

export function reportCsv(db: Db, companyId: string): string {
  const rows = db.all<{
    startedAt: string; folder: string; trigger: string; scanned: number;
    groups: number; wasted: number;
  }>(
    `SELECT s.started_at AS startedAt, f.label AS folder, s.trigger_kind AS trigger,
       s.scanned, s.groups_count AS groups, s.wasted_bytes AS wasted
     FROM scans s JOIN folders f ON f.id = s.folder_id
     WHERE s.company_id = ? AND s.status = 'done' ORDER BY s.started_at DESC`,
    companyId,
  );
  return toCsv(
    ["started_at", "folder", "trigger", "files_scanned", "groups", "wasted_bytes"],
    rows.map((r) => [r.startedAt, r.folder, r.trigger, r.scanned, r.groups, r.wasted]),
  );
}

/** Account backup: structure and history only. Never password hashes,
    sessions, reset tokens, provider ids or Pix codes. */
export function accountBackup(db: Db, companyId: string, userEmail: string): Record<string, unknown> {
  const company = db.get<{ name: string; plan: string; createdAt: string }>(
    "SELECT name, plan, created_at AS createdAt FROM companies WHERE id = ?", companyId,
  );
  return {
    format: "talvo-backup-1",
    exportedAt: new Date().toISOString(),
    account: { email: userEmail },
    company,
    folders: db.all(
      `SELECT label, path, rule, preferred_path AS preferredPath, schedule,
         schedule_time AS scheduleTime, min_size AS minSize, created_at AS createdAt
       FROM folders WHERE company_id = ? ORDER BY created_at`, companyId),
    scans: db.all(
      `SELECT started_at AS startedAt, finished_at AS finishedAt, trigger_kind AS trigger,
         status, scanned, groups_count AS groups, wasted_bytes AS wastedBytes
       FROM scans WHERE company_id = ? ORDER BY started_at`, companyId),
    quarantine: db.all(
      `SELECT original_path AS originalPath, size, sha256, status,
         created_at AS createdAt, restored_at AS restoredAt
       FROM quarantine_items WHERE company_id = ? ORDER BY created_at`, companyId),
    invoices: db.all(
      `SELECT code, description, total_cents AS totalCents, paid_cents AS paidCents,
         currency, created_at AS createdAt
       FROM invoices WHERE company_id = ? ORDER BY created_at`, companyId),
  };
}
