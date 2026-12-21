<script setup lang="ts">
import { computed } from "vue";
import { bytes, dirName } from "../api";
import { useCtx } from "../context";
import type { GroupRow } from "../groupModel";
import Icon from "../ui/Icon.vue";
import InfoTip from "../ui/InfoTip.vue";
import UiCheck from "../ui/UiCheck.vue";
import UiMenu from "../ui/UiMenu.vue";
import UiSegment from "../ui/UiSegment.vue";
import { useWorkspace } from "../wsContext";

defineProps<{ row: GroupRow; selected: boolean; sheet: boolean }>();
const emit = defineEmits<{ toggle: [value: boolean]; close: [] }>();
const { t, locale } = useCtx();
const ws = useWorkspace();

const folder = computed(() => ws.activeFolder.value);
const rules = computed(() => [
  { value: "newest", label: t.value.ruleNewest },
  { value: "oldest", label: t.value.ruleOldest },
  { value: "preferred", label: t.value.rulePreferred },
]);

function fmtDate(sec: number): string {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }).format(new Date(sec * 1000));
}
function changeRule(rule: string): void {
  if (!folder.value || rule === folder.value.rule) return;
  void ws.patchFolder(folder.value, { rule }, t.value.ruleSaved);
}
function preferFolder(path: string): void {
  if (!folder.value) return;
  void ws.patchFolder(folder.value, { rule: "preferred", preferredPath: dirName(path) }, t.value.ruleSaved);
}
function copyPath(path: string): void {
  void navigator.clipboard?.writeText(path).then(() => ws.notify(t.value.copied));
}
function menuFor(path: string, kept: boolean) {
  return [
    ...(kept ? [] : [{ label: t.value.preferThisFolder, icon: "folder-open", run: () => preferFolder(path) }]),
    { label: t.value.copyPath, icon: "copy", run: () => copyPath(path) },
  ];
}
</script>

<template>
  <aside class="ficha detalhe" :class="{ aberto: sheet }" :aria-label="row.name">
    <div class="detalhe-cabecalho">
      <h2>{{ row.name }}</h2>
      <span class="selo" :class="row.resolved ? 'selo-ok' : 'selo-quarantine'">
        {{ row.resolved ? t.resolvedOne : t.pendingOne }}
      </span>
      <button type="button" class="btn-fechar detalhe-fechar" :aria-label="t.close" @click="emit('close')">
        <Icon name="x" />
      </button>
    </div>
    <p class="meta">
      {{ bytes(row.group.size, locale) }} × {{ row.group.copies }} {{ t.copies }} ·
      <span class="forte">{{ bytes(row.openBytes, locale) }}</span> {{ t.recoverable }}
    </p>
    <p class="copia-hash mono"><span class="sr">{{ t.hash }} </span>{{ row.group.sha256 }}</p>

    <div class="detalhe-regra">
      <span class="rotulo-campo">{{ t.rule }} <InfoTip :text="t.infoRule" /></span>
      <UiSegment :model-value="folder?.rule ?? 'newest'" :options="rules" :label="t.rule" @update:model-value="changeRule" />
      <p class="meta">{{ t.ruleScope }} {{ folder?.label }}</p>
    </div>

    <ul class="copias-lista">
      <li
        v-for="file in row.group.files" :key="file.id" class="copia-item"
        :class="{ mantida: file.keep === 1, fora: file.quarantined === 1 }"
      >
        <div class="copia-corpo">
          <p class="mono caminho">{{ file.path }}</p>
          <p class="meta">
            {{ fmtDate(file.mtime) }}
            <span v-if="file.keep === 1" class="selo selo-keep">{{ t.keep }}</span>
            <span v-else-if="file.quarantined === 1" class="selo selo-quarantine">{{ t.quarantined }}</span>
            <span v-else class="selo">{{ t.duplicate }}</span>
          </p>
        </div>
        <UiMenu :items="menuFor(file.path, file.keep === 1)" :label="t.actions" />
      </li>
    </ul>

    <UiCheck
      v-if="!row.resolved" :model-value="selected" :label="t.includeInQuarantine"
      @update:model-value="emit('toggle', $event)"
    />
    <p v-else class="meta">{{ t.resolvedHint }}</p>
  </aside>
</template>
