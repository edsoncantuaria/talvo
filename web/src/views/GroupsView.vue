<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { bytes } from "../api";
import { useCtx } from "../context";
import { deriveGroup, filterRows } from "../groupModel";
import type { StatusFilter } from "../groupModel";
import GroupDetail from "./GroupDetail.vue";
import GroupsEmpty from "./GroupsEmpty.vue";
import Icon from "../ui/Icon.vue";
import InfoTip from "../ui/InfoTip.vue";
import UiCheck from "../ui/UiCheck.vue";
import UiMenu from "../ui/UiMenu.vue";
import UiModal from "../ui/UiModal.vue";
import UiSelect from "../ui/UiSelect.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();
const query = ref("");
const status = ref<StatusFilter>("open");
const ext = ref("");
const minSize = ref("0");
const selected = ref<Set<string>>(new Set());
const currentId = ref("");
const sheetOpen = ref(false);
const confirmOpen = ref(false);

const rows = computed(() => ws.groups.value.map(deriveGroup));
const visible = computed(() => filterRows(rows.value, {
  query: query.value, status: status.value, ext: ext.value, minSize: Number(minSize.value),
}));
const current = computed(() => visible.value.find((r) => r.group.id === currentId.value) ?? visible.value[0] ?? null);
const openBytes = computed(() => rows.value.reduce((s, r) => s + r.openBytes, 0));
const movedBytes = computed(() => rows.value.reduce((s, r) => s + r.recoveredBytes, 0));
const rulerOpen = computed(() => {
  const total = openBytes.value + movedBytes.value;
  return total === 0 ? 0 : (openBytes.value / total) * 100;
});
const pendingIds = computed(() => rows.value.filter((r) => !r.resolved).map((r) => r.group.id));
const selectedRows = computed(() => rows.value.filter((r) => selected.value.has(r.group.id) && !r.resolved));
const selectedBytes = computed(() => selectedRows.value.reduce((s, r) => s + r.openBytes, 0));
const allSelected = computed(() => pendingIds.value.length > 0 && selectedRows.value.length === pendingIds.value.length);
const extOptions = computed(() => [
  { value: "", label: t.value.anyExt },
  ...[...new Set(rows.value.map((r) => r.ext).filter(Boolean))].sort().map((e) => ({ value: e, label: `.${e}` })),
]);
const sizeOptions = computed(() => [
  { value: "0", label: t.value.anySize },
  { value: String(1 << 20), label: "≥ 1 MB" },
  { value: String(10 << 20), label: "≥ 10 MB" },
  { value: String(100 << 20), label: "≥ 100 MB" },
]);
const folderOptions = computed(() => ws.folders.value.map((f) => ({ value: f.id, label: f.label })));
const statusChips = computed<{ value: StatusFilter; label: string }[]>(() => [
  { value: "open", label: t.value.statusOpen },
  { value: "resolved", label: t.value.statusResolved },
  { value: "all", label: t.value.allGroups },
]);
const menuItems = computed(() => [
  {
    label: t.value.exportCsv, icon: "download",
    run: () => { location.href = `/api/export/groups.csv?scan=${ws.scan.value?.id ?? ""}`; },
  },
  ...(ws.activeFolder.value ? [{
    label: t.value.scanAgain, icon: "scan-line",
    run: () => { void ws.scanFolder(ws.activeFolder.value as NonNullable<typeof ws.activeFolder.value>); },
  }] : []),
]);

watch(() => ws.scan.value?.id, () => { selected.value = new Set(); currentId.value = ""; });

function toggle(id: string, value: boolean): void {
  const next = new Set(selected.value);
  if (value) next.add(id); else next.delete(id);
  selected.value = next;
}
function toggleAll(value: boolean): void {
  selected.value = value ? new Set(pendingIds.value) : new Set();
}
function open(id: string): void { currentId.value = id; sheetOpen.value = true; }

async function confirmMove(): Promise<void> {
  const ok = await ws.quarantineGroups(selectedRows.value.map((r) => r.group.id));
  confirmOpen.value = false;
  if (ok) selected.value = new Set();
}
</script>

<template>
  <section>
    <GroupsEmpty v-if="!ws.scan.value" />
    <template v-else>
      <header class="conteudo-cabecalho">
        <h1>{{ t.groups }}</h1>
        <UiSelect
          v-if="folderOptions.length > 1" :model-value="ws.activeFolderId.value"
          :options="folderOptions" :label="t.folders" @update:model-value="ws.selectFolder"
        />
        <span class="meta">{{ ws.scan.value.folderLabel ?? ws.activeFolder.value?.label }}</span>
        <span class="espaco" />
        <UiMenu :items="menuItems" :label="t.actions" />
        <button type="button" class="btn btn-primario" :disabled="selectedRows.length === 0" @click="confirmOpen = true">
          <Icon name="archive" />{{ t.moveToQuarantine }}
        </button>
      </header>

      <div class="economia-faixa">
        <p class="meta">
          <strong class="forte">{{ bytes(openBytes, locale) }}</strong> {{ t.recoverable }}
          · <strong class="forte verde">{{ bytes(movedBytes, locale) }}</strong> {{ t.inQuarantine }}
          <InfoTip :text="t.infoQuarantine" />
        </p>
        <div class="regua" role="img" :aria-label="`${bytes(openBytes, locale)} / ${bytes(movedBytes, locale)}`">
          <span class="regua-seg regua-assenta" :style="{ width: `${rulerOpen}%` }" />
          <span class="regua-seg livre regua-assenta" :style="{ width: `${rows.length ? 100 - rulerOpen : 0}%` }" />
        </div>
      </div>

      <div class="revisao">
        <div>
          <div class="barra-filtro">
            <input
              v-model="query" type="search" class="busca" :placeholder="t.searchGroups"
              :aria-label="t.searchGroups"
            />
            <UiSelect v-model="ext" :options="extOptions" :label="t.extension" />
            <UiSelect v-model="minSize" :options="sizeOptions" :label="t.size" />
          </div>
          <div class="barra-filtro">
            <button
              v-for="chip in statusChips" :key="chip.value" type="button" class="chip-filtro"
              :class="{ ativa: status === chip.value }" :aria-pressed="status === chip.value" @click="status = chip.value"
            >
              {{ chip.label }}
            </button>
            <span class="espaco" />
            <UiCheck
              v-if="pendingIds.length" :model-value="allSelected" :label="t.selectAllPending"
              @update:model-value="toggleAll"
            />
          </div>
          <div v-if="visible.length === 0" class="vazio vazio-pequeno">
            <p>{{ rows.length === 0 ? t.emptyGroups : t.noMatch }}</p>
            <button
              v-if="rows.length > 0" type="button" class="btn btn-vazado"
              @click="query = ''; ext = ''; minSize = '0'; status = 'all'"
            >
              {{ t.clearSearch }}
            </button>
          </div>
          <div v-else class="ficha lista-mestre" role="list" :aria-label="t.groups">
            <div
              v-for="row in visible" :key="row.group.id" class="grupo-linha" role="listitem"
              :class="{ ativa: current?.group.id === row.group.id, resolvido: row.resolved }"
            >
              <UiCheck
                :model-value="selected.has(row.group.id)" :label="row.name" hide-label
                :class="{ invisivel: row.resolved }" @update:model-value="toggle(row.group.id, $event)"
              />
              <button type="button" class="grupo-abrir" :aria-current="current?.group.id === row.group.id" @click="open(row.group.id)">
                <span class="grupo-nome"><span class="forte">{{ row.name }}</span></span>
                <span class="meta">
                  {{ row.group.copies }} {{ t.copies }} · {{ bytes(row.group.size, locale) }}
                </span>
              </button>
              <span class="grupo-valor mono">{{ row.resolved ? "—" : bytes(row.openBytes, locale) }}</span>
              <span class="copias-pilha" aria-hidden="true">
                <span
                  v-for="f in row.group.files" :key="f.id" class="ficha-copia"
                  :class="{ mantida: f.keep === 1, fora: f.quarantined === 1 }"
                />
              </span>
            </div>
          </div>
        </div>
        <GroupDetail
          v-if="current" :row="current" :selected="selected.has(current.group.id)" :sheet="sheetOpen"
          @toggle="toggle(current.group.id, $event)" @close="sheetOpen = false"
        />
      </div>

      <UiModal v-if="confirmOpen" :title="t.confirmTitle" alert @close="confirmOpen = false">
        <p>{{ t.confirmBody }}</p>
        <p class="forte">{{ selectedRows.length }} {{ t.groups.toLowerCase() }} · {{ bytes(selectedBytes, locale) }}</p>
        <div class="modal-acoes">
          <button type="button" class="btn btn-vazado" data-autofocus @click="confirmOpen = false">{{ t.cancel }}</button>
          <button type="button" class="btn btn-primario" @click="confirmMove">{{ t.confirmYes }}</button>
        </div>
      </UiModal>
    </template>
  </section>
</template>
