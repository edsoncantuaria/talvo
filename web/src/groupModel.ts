import type { DupGroup } from "./api";
import { baseName, extOf } from "./api";

export type StatusFilter = "open" | "resolved" | "all";

export interface GroupRow {
  group: DupGroup;
  name: string;
  ext: string;
  openFiles: number;
  openBytes: number;
  recoveredBytes: number;
  resolved: boolean;
}

/** One reviewable row per duplicate group, with what is still recoverable. */
export function deriveGroup(group: DupGroup): GroupRow {
  const openFiles = group.files.filter((f) => f.keep === 0 && f.quarantined === 0).length;
  const moved = group.files.filter((f) => f.quarantined === 1).length;
  const names = group.files.map((f) => baseName(f.path)).sort((a, b) => a.length - b.length);
  const name = names[0] ?? "";
  return {
    group, name, ext: extOf(name), openFiles,
    openBytes: openFiles * group.size, recoveredBytes: moved * group.size,
    resolved: openFiles === 0,
  };
}

export interface GroupFilter { query: string; status: StatusFilter; ext: string; minSize: number }

export function filterRows(rows: GroupRow[], filter: GroupFilter): GroupRow[] {
  const q = filter.query.trim().toLowerCase();
  return rows
    .filter((r) => {
      if (filter.status === "open" && r.resolved) return false;
      if (filter.status === "resolved" && !r.resolved) return false;
      if (filter.ext && r.ext !== filter.ext) return false;
      if (r.group.size < filter.minSize) return false;
      return !q || r.group.files.some((f) => f.path.toLowerCase().includes(q));
    })
    .sort((a, b) => Number(a.resolved) - Number(b.resolved) || b.openBytes - a.openBytes || b.group.wastedBytes - a.group.wastedBytes);
}
