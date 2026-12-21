import { execFile } from "node:child_process";
import { existsSync, mkdirSync, realpathSync, renameSync, copyFileSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import type { Db, DupFile, DupGroup, Folder, QuarantineItem, Scan } from "./db.js";
import { HttpError, id, nowIso } from "./util.js";

const execFileAsync = promisify(execFile);

export interface EngineGroup {
  size: number; sha256: string; copies: number; wastedBytes: number;
  files: { path: string; mtime: number; inode: number; hardlinks: string[] }[];
}
export interface EngineResult {
  scanned: number; skippedLinks: number; errors: number;
  groups: EngineGroup[]; totals: { groups: number; wastedBytes: number };
}

export function allowedRoots(): string[] {
  const raw = process.env.TALVO_ALLOWED_ROOTS ?? "";
  const roots = raw.split(":").map((s) => s.trim()).filter(Boolean);
  if (roots.length === 0) roots.push(resolve(process.cwd(), "data", "pastas"));
  return roots.map((r) => {
    mkdirSync(r, { recursive: true });
    return realpathSync(r);
  });
}

/** A folder is only scannable when its real path sits inside an authorized
    root configured by the operator — never wherever the browser asks. */
export function resolveAuthorized(input: string): string {
  if (!input || input.includes("\0")) throw new HttpError(400, "Informe o caminho da pasta.");
  let real: string;
  try {
    real = realpathSync(resolve(input));
  } catch {
    throw new HttpError(400, "Esta pasta não existe no servidor. Confira o caminho.");
  }
  const ok = allowedRoots().some((root) => real === root || real.startsWith(root + sep));
  if (!ok) {
    throw new HttpError(403, "Esta pasta não está entre as raízes autorizadas no servidor (TALVO_ALLOWED_ROOTS).");
  }
  return real;
}

export function dupfindBin(): string {
  return process.env.DUPFIND_BIN ?? resolve(process.cwd(), "dupfind");
}

export async function runEngine(path: string, minSize: number): Promise<EngineResult> {
  const args = ["--json", "--threads", "4"];
  if (minSize > 0) args.push("--min-size", String(minSize));
  args.push(path);
  try {
    const { stdout } = await execFileAsync(dupfindBin(), args, {
      timeout: 10 * 60 * 1000, maxBuffer: 64 * 1024 * 1024, shell: false,
    });
    return JSON.parse(stdout) as EngineResult;
  } catch (err) {
    const e = err as { stdout?: string; code?: number };
    if (e.stdout && e.code === 3) return JSON.parse(e.stdout) as EngineResult;
    throw new HttpError(502, "O motor dupfind falhou nesta varredura. Confira se o binário foi compilado (make).");
  }
}

export function chooseKeep(
  files: { path: string; mtime: number }[], rule: string, preferredPath: string,
): number {
  if (rule === "preferred" && preferredPath) {
    const pref = preferredPath.endsWith(sep) ? preferredPath : preferredPath + sep;
    const idx = files.findIndex((f) => f.path === preferredPath || f.path.startsWith(pref));
    if (idx >= 0) return idx;
  }
  let best = 0;
  for (let i = 1; i < files.length; i++) {
    const cur = files[i]; const champ = files[best];
    if (!cur || !champ) continue;
    if (rule === "oldest" ? cur.mtime < champ.mtime : cur.mtime > champ.mtime) best = i;
  }
  return best;
}

/** Next scheduled run. Weekly runs use `weekday` (0 = Sunday) when given;
    without it they fall back to "same weekday as now". */
export function nextRun(
  schedule: string, time: string, from = new Date(), weekday?: number,
): string | null {
  if (schedule === "none") return null;
  const [hh, mm] = time.split(":").map((v) => Number(v) || 0);
  const next = new Date(from);
  next.setHours(hh ?? 3, mm ?? 0, 0, 0);
  if (schedule === "weekly" && weekday !== undefined) {
    next.setDate(next.getDate() + ((weekday - next.getDay() + 7) % 7));
    if (next <= from) next.setDate(next.getDate() + 7);
  } else if (next <= from) {
    next.setDate(next.getDate() + (schedule === "weekly" ? 7 : 1));
  }
  return next.toISOString();
}

/** Re-applies the keep rule to the latest scan of a folder without rescanning.
    Groups already (partly) quarantined are left alone. */
export function reapplyRule(db: Db, folder: Folder): void {
  const scan = db.get<{ id: string }>(
    "SELECT id FROM scans WHERE folder_id = ? AND status = 'done' ORDER BY started_at DESC LIMIT 1",
    folder.id,
  );
  if (!scan) return;
  const groups = db.all<{ id: string }>("SELECT id FROM dup_groups WHERE scan_id = ?", scan.id);
  db.tx(() => {
    for (const group of groups) {
      const files = db.all<{ id: string; path: string; mtime: number; quarantined: number }>(
        "SELECT id, path, mtime, quarantined FROM dup_files WHERE group_id = ? ORDER BY path",
        group.id,
      );
      if (files.some((f) => f.quarantined === 1)) continue;
      const keepIdx = chooseKeep(files, folder.rule, folder.preferredPath);
      files.forEach((f, i) => db.run("UPDATE dup_files SET keep = ? WHERE id = ?", i === keepIdx ? 1 : 0, f.id));
    }
  });
}

export async function runScan(
  db: Db, folder: Folder, triggerKind: "manual" | "scheduled",
): Promise<Scan> {
  const scan: Scan = {
    id: id("scn"), companyId: folder.companyId, folderId: folder.id,
    triggerKind, status: "running", scanned: 0, groupsCount: 0,
    wastedBytes: 0, errors: 0, startedAt: nowIso(), finishedAt: null,
  };
  db.run(
    "INSERT INTO scans (id, company_id, folder_id, trigger_kind, status, started_at) VALUES (?, ?, ?, ?, ?, ?)",
    scan.id, scan.companyId, scan.folderId, triggerKind, scan.status, scan.startedAt,
  );
  try {
    const path = resolveAuthorized(folder.path);
    const result = await runEngine(path, folder.minSize);
    db.tx(() => {
      for (const g of result.groups) {
        const groupId = id("grp");
        db.run(
          "INSERT INTO dup_groups (id, scan_id, size, sha256, copies, wasted_bytes) VALUES (?, ?, ?, ?, ?, ?)",
          groupId, scan.id, g.size, g.sha256, g.copies, g.wastedBytes,
        );
        const keepIdx = chooseKeep(g.files, folder.rule, folder.preferredPath);
        g.files.forEach((f, i) => {
          db.run(
            "INSERT INTO dup_files (id, group_id, path, mtime, keep) VALUES (?, ?, ?, ?, ?)",
            id("fil"), groupId, f.path, f.mtime, i === keepIdx ? 1 : 0,
          );
        });
      }
      db.run(
        "UPDATE scans SET status = 'done', scanned = ?, groups_count = ?, wasted_bytes = ?, errors = ?, finished_at = ? WHERE id = ?",
        result.scanned, result.totals.groups, result.totals.wastedBytes,
        result.errors, nowIso(), scan.id,
      );
      if (triggerKind === "scheduled") {
        db.run("UPDATE folders SET next_run_at = ? WHERE id = ?",
          nextRun(folder.schedule, folder.scheduleTime, new Date(), folder.scheduleDay), folder.id);
      }
    });
  } catch (err) {
    db.run("UPDATE scans SET status = 'failed', finished_at = ? WHERE id = ?",
      nowIso(), scan.id);
    throw err;
  }
  return db.get<Scan>(
    "SELECT id, company_id AS companyId, folder_id AS folderId, trigger_kind AS triggerKind, status, scanned, groups_count AS groupsCount, wasted_bytes AS wastedBytes, errors, started_at AS startedAt, finished_at AS finishedAt FROM scans WHERE id = ?",
    scan.id,
  ) as Scan;
}

export async function runDueScans(db: Db, now = new Date()): Promise<number> {
  const due = db.all<Folder>(
    `SELECT id, company_id AS companyId, label, path, rule,
       preferred_path AS preferredPath, schedule, schedule_time AS scheduleTime,
       schedule_day AS scheduleDay, next_run_at AS nextRunAt, min_size AS minSize, created_at AS createdAt
     FROM folders WHERE schedule != 'none' AND next_run_at IS NOT NULL AND next_run_at <= ?`,
    now.toISOString(),
  );
  let ran = 0;
  for (const folder of due) {
    try { await runScan(db, folder, "scheduled"); ran++; }
    catch { /* scan row already marked failed; scheduler keeps going */ }
  }
  return ran;
}

function quarantineRoot(): string {
  const root = process.env.TALVO_QUARANTINE_DIR
    ?? resolve(process.cwd(), "data", "quarentena");
  mkdirSync(root, { recursive: true });
  return root;
}

function moveNeverOverwrite(src: string, dstDir: string): string {
  mkdirSync(dstDir, { recursive: true });
  let dst = join(dstDir, basename(src));
  let attempt = 0;
  while (existsSync(dst)) dst = join(dstDir, `${basename(src)}.${++attempt}`);
  try {
    renameSync(src, dst);
  } catch {
    copyFileSync(src, dst);
    unlinkSync(src);
  }
  return dst;
}

/** Moves every non-keep copy of the chosen groups into quarantine.
    Nothing is deleted; each move is recorded and can be restored. */
export function quarantineGroups(
  db: Db, companyId: string, scanId: string, groupIds: string[],
): QuarantineItem[] {
  const scan = db.get<Scan>(
    "SELECT id, company_id AS companyId FROM scans WHERE id = ? AND company_id = ?",
    scanId, companyId,
  );
  if (!scan) throw new HttpError(404, "Varredura não encontrada.");
  const items: QuarantineItem[] = [];
  for (const groupId of groupIds) {
    const group = db.get<DupGroup>(
      "SELECT id, scan_id AS scanId, size, sha256, copies, wasted_bytes AS wastedBytes FROM dup_groups WHERE id = ? AND scan_id = ?",
      groupId, scanId,
    );
    if (!group) continue;
    const files = db.all<DupFile>(
      "SELECT id, group_id AS groupId, path, mtime, keep, quarantined FROM dup_files WHERE group_id = ?",
      groupId,
    );
    for (const file of files) {
      if (file.keep === 1 || file.quarantined === 1) continue;
      resolveAuthorized(dirname(file.path));
      if (!existsSync(file.path)) continue;
      const dstDir = join(quarantineRoot(), companyId, scanId, group.sha256.slice(0, 12));
      const dst = moveNeverOverwrite(file.path, dstDir);
      const item: QuarantineItem = {
        id: id("qrt"), companyId, scanId, originalPath: file.path,
        quarantinePath: dst, size: group.size, sha256: group.sha256,
        status: "quarantined", createdAt: nowIso(), restoredAt: null,
      };
      db.tx(() => {
        db.run(
          "INSERT INTO quarantine_items (id, company_id, scan_id, original_path, quarantine_path, size, sha256, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
          item.id, item.companyId, item.scanId, item.originalPath,
          item.quarantinePath, item.size, item.sha256, item.status, item.createdAt,
        );
        db.run("UPDATE dup_files SET quarantined = 1 WHERE id = ?", file.id);
      });
      items.push(item);
    }
  }
  if (items.length === 0) {
    throw new HttpError(409, "Nada para quarentenar: as cópias escolhidas já saíram ou só restou a cópia mantida.");
  }
  return items;
}

export function restoreItem(db: Db, companyId: string, itemId: string): QuarantineItem {
  const item = db.get<QuarantineItem>(
    `SELECT id, company_id AS companyId, scan_id AS scanId,
       original_path AS originalPath, quarantine_path AS quarantinePath,
       size, sha256, status, created_at AS createdAt, restored_at AS restoredAt
     FROM quarantine_items WHERE id = ? AND company_id = ?`,
    itemId, companyId,
  );
  if (!item) throw new HttpError(404, "Item de quarentena não encontrado.");
  if (item.status !== "quarantined") throw new HttpError(409, "Este item já foi restaurado.");
  if (!existsSync(item.quarantinePath)) {
    throw new HttpError(409, "O arquivo não está mais na quarentena. Não é possível restaurar.");
  }
  if (existsSync(item.originalPath)) {
    throw new HttpError(409, "Já existe um arquivo no caminho original. Nada é sobrescrito: mover ou renomear o arquivo atual e tentar de novo.");
  }
  mkdirSync(dirname(item.originalPath), { recursive: true });
  try { renameSync(item.quarantinePath, item.originalPath); }
  catch { copyFileSync(item.quarantinePath, item.originalPath); unlinkSync(item.quarantinePath); }
  db.run("UPDATE quarantine_items SET status = 'restored', restored_at = ? WHERE id = ?",
    nowIso(), item.id);
  db.run("UPDATE dup_files SET quarantined = 0 WHERE path = ?", item.originalPath);
  return { ...item, status: "restored", restoredAt: nowIso() };
}
