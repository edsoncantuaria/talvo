import { computed, ref } from "vue";
import type { ComputedRef } from "vue";
import type { DupGroup, Folder, Invoice, QuarantineItem, ReportData, Scan } from "./api";
import { api, bytes } from "./api";
import type { Messages } from "./i18n";

export type Tab = "groups" | "folders" | "quarantine" | "report" | "billing" | "company";
export interface ToastAction { label: string; run: () => void }
export interface FolderPayload {
  label: string; path: string; rule: string; preferredPath: string;
  schedule: string; scheduleTime: string; scheduleDay: number; minSize: number;
}

/** Shared state of the signed-in panel. Every screen reads the same lists, so
    a folder, group, quarantine item or invoice means the same thing everywhere. */
export function createWorkspace(t: ComputedRef<Messages>, locale: ComputedRef<string>) {
  const tab = ref<Tab>("groups");
  const folders = ref<Folder[]>([]);
  const scans = ref<Scan[]>([]);
  const quarantine = ref<QuarantineItem[]>([]);
  const invoices = ref<Invoice[]>([]);
  const report = ref<ReportData | null>(null);
  const roots = ref<string[]>([]);
  const loaded = ref(false);
  const error = ref("");
  const toast = ref<{ text: string; action?: ToastAction } | null>(null);
  const activeFolderId = ref("");
  const scan = ref<Scan | null>(null);
  const groups = ref<DupGroup[]>([]);
  const scanning = ref("");
  const folderDialog = ref<{ folder: Folder | null } | null>(null);

  const activeFolder = computed(() => folders.value.find((f) => f.id === activeFolderId.value) ?? null);

  function openFolderDialog(folder: Folder | null = null): void { folderDialog.value = { folder }; }
  function closeFolderDialog(): void { folderDialog.value = null; }
  function notify(text: string, action?: ToastAction): void { toast.value = { text, action }; }
  function go(next: Tab): void { tab.value = next; error.value = ""; }
  function lastScanOf(folderId: string): Scan | undefined {
    return scans.value.find((s) => s.folderId === folderId && s.status === "done");
  }

  async function guard(fn: () => Promise<void>): Promise<boolean> {
    error.value = "";
    try { await fn(); return true; }
    catch (err) { error.value = err instanceof Error ? err.message : String(err); return false; }
  }

  async function openScan(scanId: string): Promise<void> {
    const data = await api<{ scan: Scan; groups: DupGroup[] }>(`/api/scans/${scanId}`);
    scan.value = { ...data.scan, folderLabel: scans.value.find((s) => s.id === scanId)?.folderLabel };
    groups.value = data.groups;
  }

  async function refresh(): Promise<void> {
    const [f, s, q, inv, rep, r] = await Promise.all([
      api<{ folders: Folder[] }>("/api/folders"),
      api<{ scans: Scan[] }>("/api/scans"),
      api<{ items: QuarantineItem[] }>("/api/quarantine"),
      api<{ invoices: Invoice[] }>("/api/invoices"),
      api<ReportData>("/api/report"),
      api<{ roots: string[] }>("/api/roots"),
    ]);
    folders.value = f.folders; scans.value = s.scans; quarantine.value = q.items;
    invoices.value = inv.invoices; report.value = rep; roots.value = r.roots;
    if (!folders.value.some((x) => x.id === activeFolderId.value)) {
      activeFolderId.value = (folders.value.find((x) => lastScanOf(x.id)) ?? folders.value[0])?.id ?? "";
    }
    const latest = activeFolderId.value ? lastScanOf(activeFolderId.value) : undefined;
    if (latest) await openScan(latest.id);
    else { scan.value = null; groups.value = []; }
    loaded.value = true;
  }

  async function selectFolder(folderId: string): Promise<void> {
    activeFolderId.value = folderId;
    await guard(refresh);
  }

  async function scanFolder(folder: Folder): Promise<boolean> {
    scanning.value = folder.id;
    activeFolderId.value = folder.id;
    const ok = await guard(async () => {
      await api(`/api/folders/${folder.id}/scan`, { method: "POST", body: "{}" });
      await refresh();
    });
    scanning.value = "";
    if (ok) {
      const found = report.value?.history.find((h) => h.id === scan.value?.id);
      notify(`${folder.label}: ${found?.groupsCount ?? scan.value?.groupsCount ?? 0} ${t.value.groups.toLowerCase()}`,
        { label: t.value.viewGroups, run: () => go("groups") });
    }
    return ok;
  }

  async function saveFolder(payload: FolderPayload, editingId?: string): Promise<void> {
    if (editingId) await api(`/api/folders/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
    else {
      const data = await api<{ folder: Folder }>("/api/folders", { method: "POST", body: JSON.stringify(payload) });
      activeFolderId.value = data.folder.id;
    }
    await refresh();
    notify(t.value.saved, { label: t.value.folders, run: () => go("folders") });
  }

  async function patchFolder(folder: Folder, patch: Partial<FolderPayload>, message: string): Promise<boolean> {
    return guard(async () => {
      await api(`/api/folders/${folder.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      await refresh();
      notify(message);
    });
  }

  async function removeFolder(folder: Folder): Promise<boolean> {
    return guard(async () => {
      await api(`/api/folders/${folder.id}`, { method: "DELETE" });
      await refresh();
      notify(t.value.folderRemoved);
    });
  }

  async function quarantineGroups(groupIds: string[]): Promise<boolean> {
    if (!scan.value) return false;
    return guard(async () => {
      const data = await api<{ movedBytes: number }>(`/api/scans/${scan.value?.id}/quarantine`, {
        method: "POST", body: JSON.stringify({ groupIds }),
      });
      await refresh();
      notify(`${bytes(data.movedBytes, locale.value)} → ${t.value.quarantine}`,
        { label: t.value.viewQuarantine, run: () => go("quarantine") });
    });
  }

  async function restore(item: QuarantineItem): Promise<boolean> {
    return guard(async () => {
      await api(`/api/quarantine/${item.id}/restore`, { method: "POST", body: "{}" });
      await refresh();
      notify(t.value.restoredToast, { label: t.value.viewGroups, run: () => go("groups") });
    });
  }

  async function createInvoice(): Promise<boolean> {
    return guard(async () => {
      await api("/api/invoices", { method: "POST", body: "{}" });
      await refresh();
    });
  }

  async function cancelPayment(paymentId: string): Promise<boolean> {
    return guard(async () => {
      await api(`/api/payments/${paymentId}/cancel`, { method: "POST", body: "{}" });
      await refresh();
      notify(t.value.paymentCancelled);
    });
  }

  return {
    tab, folders, scans, quarantine, invoices, report, roots, loaded, error, toast,
    activeFolderId, activeFolder, scan, groups, scanning, folderDialog,
    openFolderDialog, closeFolderDialog, notify, go, lastScanOf, guard, refresh, openScan, selectFolder, scanFolder,
    saveFolder, patchFolder, removeFolder, quarantineGroups, restore, createInvoice, cancelPayment,
  };
}

export type Workspace = ReturnType<typeof createWorkspace>;
