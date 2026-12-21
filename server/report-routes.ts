import type { Hono } from "hono";
import type { RouteCtx } from "./context.js";
import { allowedRoots } from "./engine.js";
import { accountBackup, groupsCsv, reportCsv } from "./exports.js";
import { HttpError } from "./util.js";

/** Authorized roots, savings report and the CSV/JSON exports. */
export function registerReportRoutes(app: Hono, { db, sessionUser, companyOf }: RouteCtx): void {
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
}
