<script setup lang="ts">
import { ref } from "vue";
import type { Folder } from "../api";
import { bytes } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import InfoTip from "../ui/InfoTip.vue";
import UiMenu from "../ui/UiMenu.vue";
import UiModal from "../ui/UiModal.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();
const removing = ref<Folder | null>(null);

function fmt(iso: string | null): string {
  if (!iso) return t.value.never;
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
function ruleLabel(rule: string): string {
  return rule === "newest" ? t.value.ruleNewest : rule === "oldest" ? t.value.ruleOldest : t.value.rulePreferred;
}
function weekday(day: number): string {
  return new Intl.DateTimeFormat(locale.value, { weekday: "long" }).format(new Date(2026, 11, 13 + day));
}
function scheduleLabel(f: Folder): string {
  if (f.schedule === "none") return t.value.scheduleNone;
  if (f.schedule === "daily") return `${t.value.scheduleDaily} · ${f.scheduleTime}`;
  return `${weekday(f.scheduleDay)} · ${f.scheduleTime}`;
}
function menu(folder: Folder) {
  return [
    { label: t.value.edit, icon: "pencil", run: () => ws.openFolderDialog(folder) },
    ...(folder.schedule !== "none" ? [{
      label: t.value.cancelSchedule, icon: "ban",
      run: () => { void ws.patchFolder(folder, { schedule: "none" }, t.value.scheduleCancelled); },
    }] : []),
    { label: t.value.remove, icon: "trash-2", danger: true, run: () => { removing.value = folder; } },
  ];
}
async function confirmRemove(): Promise<void> {
  if (removing.value) await ws.removeFolder(removing.value);
  removing.value = null;
}
</script>

<template>
  <section>
    <header class="conteudo-cabecalho">
      <h1>{{ t.folders }}</h1>
      <InfoTip :text="t.infoFolders" />
      <span class="espaco" />
      <button type="button" class="btn btn-primario" @click="ws.openFolderDialog(null)">
        <Icon name="folder-plus" />{{ t.addFolder }}
      </button>
    </header>
    <div v-if="ws.folders.value.length === 0" class="vazio">
      <p>{{ t.emptyFolders }}</p>
      <p v-if="ws.roots.value.length" class="meta">{{ t.allowedRoots }}: <span class="mono">{{ ws.roots.value.join("  ·  ") }}</span></p>
      <button type="button" class="btn btn-primario" @click="ws.openFolderDialog(null)">
        <Icon name="folder-plus" />{{ t.addFirstFolder }}
      </button>
    </div>
    <ul v-else class="pastas-lista">
      <li v-for="folder in ws.folders.value" :key="folder.id" class="ficha pasta-item">
        <div class="pasta-corpo">
          <h2>{{ folder.label }}</h2>
          <p class="mono caminho">{{ folder.path }}</p>
          <dl class="pasta-dados">
            <div><dt>{{ t.rule }}</dt><dd>{{ ruleLabel(folder.rule) }}</dd></div>
            <div><dt>{{ t.schedule }}</dt><dd>{{ scheduleLabel(folder) }}</dd></div>
            <div><dt>{{ t.nextRun }}</dt><dd>{{ folder.nextRunAt ? fmt(folder.nextRunAt) : "—" }}</dd></div>
            <div><dt>{{ t.lastScan }}</dt><dd>{{ fmt(ws.lastScanOf(folder.id)?.startedAt ?? null) }}</dd></div>
            <div>
              <dt>{{ t.recoverable }}</dt>
              <dd class="mono">{{ ws.lastScanOf(folder.id) ? bytes(ws.lastScanOf(folder.id)?.wastedBytes ?? 0, locale) : "—" }}</dd>
            </div>
          </dl>
        </div>
        <div class="acoes">
          <button
            type="button" class="btn btn-vazado" :disabled="ws.scanning.value === folder.id"
            @click="ws.scanFolder(folder)"
          >
            <Icon name="scan-line" />{{ ws.scanning.value === folder.id ? t.scanning : t.scanNow }}
          </button>
          <UiMenu :items="menu(folder)" :label="t.actions" />
        </div>
      </li>
    </ul>

    <UiModal v-if="removing" :title="t.removeFolderTitle" alert @close="removing = null">
      <p>{{ t.removeFolderBody }}</p>
      <p class="mono caminho forte">{{ removing.path }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" data-autofocus @click="removing = null">{{ t.cancel }}</button>
        <button type="button" class="btn btn-perigoso" @click="confirmRemove">{{ t.removeFolderYes }}</button>
      </div>
    </UiModal>
  </section>
</template>
