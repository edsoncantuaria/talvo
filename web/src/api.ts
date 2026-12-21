export interface UserInfo { id: string; name: string; email: string }
export interface Company { id: string; name: string; logo: string; plan: string }
export interface Folder {
  id: string; label: string; path: string; rule: string;
  preferredPath: string; schedule: string; scheduleTime: string; scheduleDay: number;
  nextRunAt: string | null; minSize: number; createdAt: string;
}
export interface Scan {
  id: string; folderId: string; folderLabel?: string; triggerKind: string;
  status: string; scanned: number; groupsCount: number; wastedBytes: number;
  errors: number; startedAt: string; finishedAt: string | null;
}
export interface DupFile { id: string; path: string; mtime: number; keep: number; quarantined: number }
export interface DupGroup {
  id: string; size: number; sha256: string; copies: number;
  wastedBytes: number; files: DupFile[];
}
export interface QuarantineItem {
  id: string; originalPath: string; quarantinePath: string; size: number;
  sha256: string; status: string; createdAt: string; restoredAt: string | null;
}
export interface ReportData {
  totals: { scans: number; found: number; wasted: number; quarantinedBytes: number; quarantinedItems: number };
  history: Scan[];
}
export interface Payment {
  id: string; provider: string; amountCents: number; installments: number;
  status: string; checkoutUrl: string; pixCode: string; createdAt: string;
}
export interface Invoice {
  id: string; code: string; description: string; totalCents: number;
  paidCents: number; balanceCents: number; currency: string;
  createdAt: string; payments: Payment[];
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error ?? "Algo falhou. Tente de novo.");
  return data;
}

export const money = (cents: number, locale = "pt-BR"): string =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" }).format(cents / 100);

export const bytes = (value: number, locale = "pt-BR"): string => {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = value; let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: u === 0 ? 0 : 1 }).format(v)} ${units[u]}`;
};

export const extOf = (path: string): string => {
  const name = path.split("/").pop() ?? path;
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
};

export const baseName = (path: string): string => path.split("/").filter(Boolean).pop() ?? path;
export const dirName = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf("/"))) || "/";

export const parseMoney = (value: string): number => {
  const clean = value.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  const parsed = Number.parseFloat(clean);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
};
