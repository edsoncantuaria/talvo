<script setup lang="ts">
import Icon from "./Icon.vue";
import { computed, onMounted, ref } from "vue";
import type { Company, DupGroup, Folder, Invoice, QuarantineItem, Scan } from "../api";
import { api, bytes, money, parseMoney } from "../api";
import type { Messages } from "../i18n";
import InfoTip from "./InfoTip.vue";
import PhotoField from "./PhotoField.vue";
import UiModal from "./UiModal.vue";
import UiSelect from "./UiSelect.vue";

const props = defineProps<{ t: Messages; locale: string; company: Company }>();
const emit = defineEmits<{ company: [company: Company] }>();

type Tab = "groups" | "folders" | "quarantine" | "report" | "billing" | "company";
const tab = ref<Tab>("groups");
const error = ref("");
const notice = ref("");
const toastAction = ref<{ label: string; run: () => void } | null>(null);
const query = ref("");
const onlySelected = ref(false);
const expanded = ref<Set<string>>(new Set());
const menuFolderId = ref("");
function notify(text: string, action?: { label: string; run: () => void }): void {
  notice.value = text;
  toastAction.value = action ?? null;
}
function baseName(path: string): string {
  return path.split("/").filter(Boolean).pop() ?? path;
}
function representativeName(group: DupGroup): string {
  const names = group.files.map((f) => baseName(f.path));
  return names.sort((a, b) => a.length - b.length)[0] ?? "";
}
function shortPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts.length > 2 ? `…/${parts.slice(-2).join("/")}` : path;
}
function toggleExpanded(id: string): void {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id); else next.add(id);
  expanded.value = next;
}
const folders = ref<Folder[]>([]);
const scans = ref<Scan[]>([]);
const scan = ref<Scan | null>(null);
const groups = ref<DupGroup[]>([]);
const selected = ref<Set<string>>(new Set());
const quarantine = ref<QuarantineItem[]>([]);
const invoices = ref<Invoice[]>([]);
const report = ref<{ totals: { scans: number; wasted: number; quarantinedBytes: number; quarantinedItems: number }; history: Scan[] } | null>(null);
const scanningId = ref("");
const confirmOpen = ref(false);
const folderOpen = ref(false);
const editingFolder = ref<Folder | null>(null);
const payOpen = ref<Invoice | null>(null);

const folderForm = ref({ label: "", path: "", rule: "newest", preferredPath: "", schedule: "none", scheduleTime: "03:00", minSize: "0" });
const payForm = ref({ provider: "pix", amount: "", installments: "1" });
const companyForm = ref({ name: props.company.name, logo: props.company.logo });

const maxWasted = computed(() => Math.max(1, ...groups.value.map((g) => g.wastedBytes)));
const selectedBytes = computed(() =>
  groups.value.filter((g) => selected.value.has(g.id)).reduce((s, g) => s + g.wastedBytes, 0));
const visibleGroups = computed(() => groups.value.filter((g) => {
  if (onlySelected.value && !selected.value.has(g.id)) return false;
  const q = query.value.trim().toLowerCase();
  return !q || g.files.some((f) => f.path.toLowerCase().includes(q));
}));

async function guard(fn: () => Promise<void>): Promise<void> {
  error.value = "";
  try { await fn(); } catch (err) { error.value = err instanceof Error ? err.message : String(err); }
}

async function loadAll(): Promise<void> {
  const [f, s, q, inv, rep] = await Promise.all([
    api<{ folders: Folder[] }>("/api/folders"),
    api<{ scans: Scan[] }>("/api/scans"),
    api<{ items: QuarantineItem[] }>("/api/quarantine"),
    api<{ invoices: Invoice[] }>("/api/invoices"),
    api<{ totals: never; history: Scan[] }>("/api/report"),
  ]);
  folders.value = f.folders;
  scans.value = s.scans;
  quarantine.value = q.items;
  invoices.value = inv.invoices;
  report.value = rep as typeof report.value;
  const latest = s.scans.find((row) => row.status === "done");
  if (latest) await openScan(latest.id);
}

async function openScan(scanId: string): Promise<void> {
  const data = await api<{ scan: Scan; groups: DupGroup[] }>(`/api/scans/${scanId}`);
  const known = scans.value.find((row) => row.id === scanId);
  scan.value = { ...data.scan, folderLabel: known?.folderLabel };
  groups.value = data.groups;
  selected.value = new Set(data.groups.filter((g) => g.files.some((f) => f.keep === 0 && f.quarantined === 0)).map((g) => g.id));
}

function toggleGroup(groupId: string): void {
  const next = new Set(selected.value);
  if (next.has(groupId)) next.delete(groupId); else next.add(groupId);
  selected.value = next;
}

async function scanFolder(folder: Folder): Promise<void> {
  scanningId.value = folder.id;
  await guard(async () => {
    const data = await api<{ scan: Scan }>(`/api/folders/${folder.id}/scan`, { method: "POST", body: "{}" });
    await loadAll();
    await openScan(data.scan.id);
    tab.value = "groups";
  });
  scanningId.value = "";
}

function newFolder(): void {
  editingFolder.value = null;
  folderForm.value = { label: "", path: "", rule: "newest", preferredPath: "", schedule: "none", scheduleTime: "03:00", minSize: "0" };
  folderOpen.value = true;
}

function editFolder(folder: Folder): void {
  editingFolder.value = folder;
  folderForm.value = {
    label: folder.label, path: folder.path, rule: folder.rule,
    preferredPath: folder.preferredPath, schedule: folder.schedule,
    scheduleTime: folder.scheduleTime, minSize: String(folder.minSize),
  };
  folderOpen.value = true;
}

async function saveFolder(): Promise<void> {
  await guard(async () => {
    const payload = { ...folderForm.value, minSize: Number(folderForm.value.minSize) || 0 };
    if (editingFolder.value) {
      await api(`/api/folders/${editingFolder.value.id}`, { method: "PATCH", body: JSON.stringify(payload) });
    } else {
      await api("/api/folders", { method: "POST", body: JSON.stringify(payload) });
    }
    folderOpen.value = false;
    notify(props.t.saved, { label: props.t.folders, run: () => { tab.value = "folders"; } });
    await loadAll();
  });
}

async function removeFolder(folder: Folder): Promise<void> {
  await guard(async () => {
    await api(`/api/folders/${folder.id}`, { method: "DELETE" });
    await loadAll();
  });
}

async function confirmQuarantine(): Promise<void> {
  if (!scan.value) return;
  await guard(async () => {
    const data = await api<{ movedBytes: number }>(`/api/scans/${scan.value?.id}/quarantine`, {
      method: "POST", body: JSON.stringify({ groupIds: [...selected.value] }),
    });
    confirmOpen.value = false;
    notify(`${bytes(data.movedBytes, props.locale)} → ${props.t.quarantine}`, { label: props.t.viewQuarantine, run: () => { tab.value = "quarantine"; } });
    await loadAll();
    if (scan.value) await openScan(scan.value.id);
  });
}

async function restore(item: QuarantineItem): Promise<void> {
  await guard(async () => {
    await api(`/api/quarantine/${item.id}/restore`, { method: "POST", body: "{}" });
    notify(props.t.saved, { label: props.t.viewGroups, run: () => { tab.value = "groups"; } });
    await loadAll();
  });
}

async function newInvoice(): Promise<void> {
  await guard(async () => {
    await api("/api/invoices", { method: "POST", body: "{}" });
    await loadAll();
  });
}

function openPay(invoice: Invoice): void {
  payOpen.value = invoice;
  payForm.value = { provider: "pix", amount: (invoice.balanceCents / 100).toFixed(2).replace(".", ","), installments: "1" };
}

async function pay(): Promise<void> {
  if (!payOpen.value) return;
  await guard(async () => {
    await api(`/api/invoices/${payOpen.value?.id}/pay`, {
      method: "POST",
      body: JSON.stringify({
        provider: payForm.value.provider,
        amountCents: parseMoney(payForm.value.amount),
        installments: Number(payForm.value.installments),
      }),
    });
    payOpen.value = null;
    await loadAll();
  });
}

async function saveCompany(): Promise<void> {
  await guard(async () => {
    const data = await api<{ company: Company }>("/api/company", {
      method: "PATCH", body: JSON.stringify(companyForm.value),
    });
    emit("company", data.company);
    notify(props.t.saved);
  });
}

function fmtDate(iso: string | null): string {
  if (!iso) return props.t.never;
  return new Intl.DateTimeFormat(props.locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
function fmtMtime(sec: number): string {
  return new Intl.DateTimeFormat(props.locale, { dateStyle: "short" }).format(new Date(sec * 1000));
}
function lastScanOf(folderId: string): Scan | undefined {
  return scans.value.find((s) => s.folderId === folderId && s.status === "done");
}

onMounted(() => { void guard(loadAll); });
</script>

<template>
  <div class="painel">
    <nav class="abas" :aria-label="t.groups">
      <button type="button" :class="{ ativa: tab === 'groups' }" @click="tab = 'groups'"><Icon name="groups" />{{ t.groups }}</button>
      <button type="button" :class="{ ativa: tab === 'folders' }" @click="tab = 'folders'"><Icon name="folders" />{{ t.folders }}</button>
      <button type="button" :class="{ ativa: tab === 'quarantine' }" @click="tab = 'quarantine'"><Icon name="quarantine" />{{ t.quarantine }}</button>
      <button type="button" :class="{ ativa: tab === 'report' }" @click="tab = 'report'"><Icon name="report" />{{ t.report }}</button>
      <button type="button" :class="{ ativa: tab === 'billing' }" @click="tab = 'billing'"><Icon name="billing" />{{ t.billing }}</button>
      <button type="button" :class="{ ativa: tab === 'company' }" @click="tab = 'company'"><Icon name="company" />{{ t.company }}</button>
    </nav>

    <p v-if="error" class="aviso aviso-erro" role="alert">{{ error }}</p>
    <p v-if="notice" class="aviso aviso-ok toast-linha" role="status">
      <span>{{ notice }}</span>
      <button v-if="toastAction" type="button" class="link" @click="toastAction.run(); notice = ''">{{ toastAction.label }}</button>
      <button type="button" class="link" aria-label="×" @click="notice = ''">×</button>
    </p>

    <section v-if="tab === 'groups'">
      <div class="linha-titulo">
        <h1>{{ t.groups }}</h1>
        <span v-if="scan" class="meta">
          {{ scan.folderLabel ?? "" }} · {{ fmtDate(scan.startedAt) }} ·
          {{ scan.scanned }} {{ t.scannedFiles }} ·
          <strong>{{ bytes(scan.wastedBytes, locale) }} {{ t.wasted }}</strong>
        </span>
        <span class="espaco" />
        <button
          type="button" class="btn btn-primario" :disabled="selected.size === 0"
          @click="confirmOpen = true"
        >
          {{ t.moveToQuarantine }} ({{ bytes(selectedBytes, locale) }})
        </button>
      </div>
      <div class="barra-filtro">
        <input v-model="query" type="search" class="busca" :placeholder="t.searchGroups" :aria-label="t.searchGroups" />
        <button type="button" class="chip-filtro" :class="{ ativa: !onlySelected }" :aria-pressed="!onlySelected" @click="onlySelected = false">{{ t.allGroups }} · {{ groups.length }}</button>
        <button type="button" class="chip-filtro" :class="{ ativa: onlySelected }" :aria-pressed="onlySelected" @click="onlySelected = true">{{ t.selectedGroups }} · {{ selected.size }}</button>
        <InfoTip :text="t.infoQuarantine" />
      </div>
      <div v-if="!scan" class="vazio">
        <p>{{ t.emptyFolders }}</p>
        <button type="button" class="btn btn-primario" @click="tab = 'folders'; newFolder()">{{ t.addFolder }}</button>
      </div>
      <div v-else-if="groups.length === 0" class="vazio">
        <p>{{ t.emptyGroups }}</p>
        <button type="button" class="btn btn-primario" @click="tab = 'folders'">{{ t.scanNow }}</button>
      </div>
      <div v-else-if="visibleGroups.length === 0" class="vazio">
        <p>{{ t.emptyGroups }}</p>
        <button type="button" class="btn btn-primario" @click="query = ''; onlySelected = false">{{ t.clearSearch }}</button>
      </div>
      <div v-else class="tabela-wrap">
        <table class="tabela tabela-grupos">
          <thead>
            <tr>
              <th class="col-check"><span class="sr">{{ t.selectGroups }}</span></th>
              <th>{{ t.files }}</th><th class="num col-tamanho">{{ t.size }}</th>
              <th class="num">{{ t.wasted }}</th><th><span class="sr">{{ t.details }}</span></th>
            </tr>
          </thead>
          <tbody>
            <template v-for="group in visibleGroups" :key="group.id">
              <tr :class="{ marcada: selected.has(group.id) }">
                <td>
                  <button
                    type="button" class="check" role="checkbox"
                    :aria-checked="selected.has(group.id)" :aria-label="representativeName(group)"
                    @click="toggleGroup(group.id)"
                  >
                    <Icon v-if="selected.has(group.id)" name="check" />
                  </button>
                </td>
                <td>
                  <button type="button" class="grupo-nome" @click="toggleExpanded(group.id)">
                    <span class="forte">{{ representativeName(group) }}</span>
                    <span v-if="group.files.some((f) => f.keep === 1)" class="selo selo-keep">{{ t.keep }}</span>
                  </button>
                  <span class="meta"> · {{ group.copies }} {{ t.copies }}</span>
                </td>
                <td class="num col-tamanho">{{ bytes(group.size, locale) }}</td>
                <td class="num">
                  <span class="forte">{{ bytes(group.wastedBytes, locale) }}</span>
                  <span class="regua-mini" aria-hidden="true">
                    <span :style="{ width: `${Math.max(2, (group.wastedBytes / maxWasted) * 100)}%` }" />
                  </span>
                </td>
                <td class="num">
                  <button type="button" class="link" :aria-expanded="expanded.has(group.id)" @click="toggleExpanded(group.id)">
                    {{ expanded.has(group.id) ? t.hideDetails : t.details }}
                  </button>
                </td>
              </tr>
              <tr v-if="expanded.has(group.id)" class="linha-detalhe">
                <td />
                <td colspan="4">
                  <p class="meta">{{ t.hash }} <span class="mono">{{ group.sha256 }}</span></p>
                  <ul class="arquivos">
                    <li v-for="file in group.files" :key="file.id" :class="{ mantido: file.keep === 1, fora: file.quarantined === 1 }">
                      <span class="mono caminho" :title="file.path">{{ shortPath(file.path) }}</span>
                      <span class="meta">{{ fmtMtime(file.mtime) }}</span>
                      <span v-if="file.keep === 1" class="selo selo-keep">{{ t.keep }}</span>
                      <span v-else-if="file.quarantined === 1" class="selo">{{ t.quarantined }}</span>
                    </li>
                  </ul>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="tab === 'folders'">
      <div class="linha-titulo">
        <h1>{{ t.folders }} <InfoTip :text="t.infoFolders" /></h1>
        <span class="espaco" />
        <button type="button" class="btn btn-primario" @click="newFolder">{{ t.addFolder }}</button>
      </div>
      <div v-if="folders.length === 0" class="vazio">
        <p>{{ t.emptyFolders }}</p>
        <button type="button" class="btn btn-primario" @click="newFolder">{{ t.addFolder }}</button>
      </div>
      <div v-else class="tabela-wrap">
        <table class="tabela">
          <thead><tr><th>{{ t.folderLabel }}</th><th>{{ t.folderPath }}</th><th>{{ t.rule }}</th><th>{{ t.schedule }}</th><th>{{ t.lastScan }}</th><th class="num">{{ t.wasted }}</th><th /></tr></thead>
          <tbody>
            <tr v-for="folder in folders" :key="folder.id">
              <td class="forte">{{ folder.label }}</td>
              <td class="mono caminho">{{ folder.path }}</td>
              <td>{{ folder.rule === 'newest' ? t.ruleNewest : folder.rule === 'oldest' ? t.ruleOldest : t.rulePreferred }}</td>
              <td>{{ folder.schedule === 'none' ? t.scheduleNone : `${folder.schedule === 'daily' ? t.scheduleDaily : t.scheduleWeekly} ${folder.scheduleTime}` }}</td>
              <td>{{ fmtDate(lastScanOf(folder.id)?.startedAt ?? null) }}</td>
              <td class="num">{{ lastScanOf(folder.id) ? bytes(lastScanOf(folder.id)?.wastedBytes ?? 0, locale) : "—" }}</td>
              <td class="acoes">
                <button type="button" class="btn btn-primario btn-pequeno" :disabled="scanningId === folder.id" @click="scanFolder(folder)">
                  {{ scanningId === folder.id ? t.scanning : t.scanNow }}
                </button>
                <span class="menu-wrap">
                  <button type="button" class="btn btn-vazado btn-pequeno" aria-haspopup="menu" :aria-expanded="menuFolderId === folder.id" :aria-label="t.actions" @click="menuFolderId = menuFolderId === folder.id ? '' : folder.id">…</button>
                  <span v-if="menuFolderId === folder.id" class="menu-pop" role="menu">
                    <button type="button" role="menuitem" @click="menuFolderId = ''; editFolder(folder)">{{ t.edit }}</button>
                    <button type="button" role="menuitem" @click="menuFolderId = ''; removeFolder(folder)">{{ t.remove }}</button>
                  </span>
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="tab === 'quarantine'">
      <div class="linha-titulo"><h1>{{ t.quarantine }} <InfoTip :text="t.infoQuarantine" /></h1></div>
      <div v-if="quarantine.length === 0" class="vazio">
        <p>{{ t.emptyQuarantine }}</p>
        <button type="button" class="btn btn-primario" @click="tab = 'groups'">{{ t.viewGroups }}</button>
      </div>
      <div v-else class="tabela-wrap">
        <table class="tabela">
          <thead><tr><th>{{ t.originalPath }}</th><th class="num">{{ t.size }}</th><th>{{ t.movedAt }}</th><th>{{ t.quarantine }}</th><th /></tr></thead>
          <tbody>
            <tr v-for="item in quarantine" :key="item.id">
              <td class="mono caminho">{{ item.originalPath }}</td>
              <td class="num">{{ bytes(item.size, locale) }}</td>
              <td>{{ fmtDate(item.createdAt) }}</td>
              <td><span class="selo" :class="{ 'selo-keep': item.status === 'restored' }">{{ item.status === 'restored' ? t.restored : t.quarantined }}</span></td>
              <td class="acoes">
                <button v-if="item.status === 'quarantined'" type="button" class="btn btn-vazado btn-pequeno" @click="restore(item)">{{ t.restore }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="tab === 'report' && report">
      <div class="linha-titulo"><h1>{{ t.report }}</h1></div>
      <dl class="resumo">
        <div><dt>{{ t.scansDone }}</dt><dd>{{ report.totals.scans }}</dd></div>
        <div><dt>{{ t.currentWaste }}</dt><dd>{{ bytes(report.totals.wasted, locale) }}</dd></div>
        <div><dt>{{ t.recovered }}</dt><dd>{{ bytes(report.totals.quarantinedBytes, locale) }} ({{ report.totals.quarantinedItems }})</dd></div>
      </dl>
      <h2>{{ t.history }}</h2>
      <div class="tabela-wrap">
        <table class="tabela">
          <thead><tr><th>{{ t.folderLabel }}</th><th>{{ t.lastScan }}</th><th class="num">{{ t.scannedFiles }}</th><th class="num">{{ t.groups }}</th><th class="num">{{ t.wasted }}</th></tr></thead>
          <tbody>
            <tr v-for="row in report.history" :key="row.id">
              <td>{{ row.folderLabel }}</td><td>{{ fmtDate(row.startedAt) }}</td>
              <td class="num">{{ row.scanned }}</td><td class="num">{{ row.groupsCount }}</td>
              <td class="num forte">{{ bytes(row.wastedBytes, locale) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-else-if="tab === 'billing'">
      <div class="linha-titulo">
        <h1>{{ t.billing }}</h1><span class="espaco" />
        <button type="button" class="btn btn-primario" @click="newInvoice">{{ t.newInvoice }}</button>
      </div>
      <p class="meta">{{ t.priceBody }} {{ money(14900, locale) }}{{ t.perMonth }}. {{ t.priceNote }}</p>
      <div v-for="invoice in invoices" :key="invoice.id" class="fatura">
        <div class="linha-titulo">
          <strong>{{ invoice.code }}</strong><span>{{ invoice.description }}</span>
          <span class="espaco" />
          <span>{{ money(invoice.paidCents, locale) }} {{ t.paid }} · {{ money(invoice.balanceCents, locale) }} {{ t.balance }}</span>
          <button v-if="invoice.balanceCents > 0" type="button" class="btn btn-primario btn-pequeno" @click="openPay(invoice)">{{ t.pay }}</button>
        </div>
        <ul class="pagamentos">
          <li v-for="payment in invoice.payments" :key="payment.id">
            <span>{{ payment.provider }} · {{ money(payment.amountCents, locale) }} · {{ payment.installments }}× · {{ payment.status === 'pago' ? t.paid : t.pending }}</span>
            <a v-if="payment.checkoutUrl" :href="payment.checkoutUrl" target="_blank" rel="noreferrer">{{ t.openCheckout }}</a>
            <span v-if="payment.pixCode" class="mono pix" :title="t.pixCode">{{ payment.pixCode }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section v-else-if="tab === 'company'">
      <div class="linha-titulo"><h1>{{ t.company }}</h1></div>
      <div class="formulario">
        <label>{{ t.companyName }}<input v-model="companyForm.name" type="text" /></label>
        <span class="rotulo">{{ t.logo }}</span>
        <PhotoField
          v-model="companyForm.logo" :label="companyForm.name || 'T'"
          :choose="t.choosePhoto" :change="t.changePhoto" :remove="t.removePhoto"
        />
        <button type="button" class="btn btn-primario" @click="saveCompany">{{ t.save }}</button>
      </div>
    </section>

    <UiModal v-if="confirmOpen" :title="t.confirmTitle" @close="confirmOpen = false">
      <p>{{ t.confirmBody }}</p>
      <p class="forte">{{ selected.size }} {{ t.groups }} · {{ bytes(selectedBytes, locale) }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="confirmOpen = false">{{ t.cancel }}</button>
        <button type="button" class="btn btn-primario" @click="confirmQuarantine">{{ t.confirmYes }}</button>
      </div>
    </UiModal>

    <UiModal v-if="folderOpen" :title="t.addFolder" @close="folderOpen = false">
      <div class="formulario">
        <label>{{ t.folderLabel }}<input v-model="folderForm.label" type="text" /></label>
        <label>{{ t.folderPath }}<input v-model="folderForm.path" type="text" class="mono" /></label>
        <span class="rotulo">{{ t.rule }} <InfoTip :text="t.infoRule" /></span>
        <UiSelect
          v-model="folderForm.rule" :label="t.rule"
          :options="[
            { value: 'newest', label: t.ruleNewest },
            { value: 'oldest', label: t.ruleOldest },
            { value: 'preferred', label: t.rulePreferred },
          ]"
        />
        <label v-if="folderForm.rule === 'preferred'">{{ t.preferredPath }}<input v-model="folderForm.preferredPath" type="text" class="mono" /></label>
        <span class="rotulo">{{ t.schedule }}</span>
        <UiSelect
          v-model="folderForm.schedule" :label="t.schedule"
          :options="[
            { value: 'none', label: t.scheduleNone },
            { value: 'daily', label: t.scheduleDaily },
            { value: 'weekly', label: t.scheduleWeekly },
          ]"
        />
        <label v-if="folderForm.schedule !== 'none'">{{ t.scheduleTime }}<input v-model="folderForm.scheduleTime" type="text" placeholder="03:00" /></label>
        <label>{{ t.minSize }}<input v-model="folderForm.minSize" type="text" inputmode="numeric" /></label>
        <div class="modal-acoes">
          <button type="button" class="btn btn-vazado" @click="folderOpen = false">{{ t.cancel }}</button>
          <button type="button" class="btn btn-primario" @click="saveFolder">{{ t.save }}</button>
        </div>
      </div>
    </UiModal>

    <UiModal v-if="payOpen" :title="t.pay" @close="payOpen = null">
      <div class="formulario">
        <span class="rotulo">{{ t.provider }}</span>
        <UiSelect
          v-model="payForm.provider" :label="t.provider"
          :options="[
            { value: 'pix', label: 'Pix' },
            { value: 'stripe', label: 'Stripe' },
            { value: 'mercadopago', label: 'Mercado Pago' },
          ]"
        />
        <label>{{ t.amount }}<input v-model="payForm.amount" type="text" inputmode="decimal" /></label>
        <span class="rotulo">{{ t.installments }}</span>
        <UiSelect
          v-model="payForm.installments" :label="t.installments"
          :options="Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1}×` }))"
        />
        <div class="modal-acoes">
          <button type="button" class="btn btn-vazado" @click="payOpen = null">{{ t.cancel }}</button>
          <button type="button" class="btn btn-primario" @click="pay">{{ t.pay }}</button>
        </div>
      </div>
    </UiModal>
  </div>
</template>
