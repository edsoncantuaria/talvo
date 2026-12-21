<script setup lang="ts">
import { computed } from "vue";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import { useWorkspace } from "../wsContext";

const { t } = useCtx();
const ws = useWorkspace();
const hasFolder = computed(() => ws.folders.value.length > 0);
const hasScan = computed(() => ws.scans.value.some((s) => s.status === "done"));
const first = computed(() => ws.folders.value[0] ?? null);
const steps = computed(() => [
  { label: t.value.step1, done: hasFolder.value },
  { label: t.value.step2, done: hasScan.value },
  { label: t.value.step3, done: false },
]);

function act(): void {
  if (!hasFolder.value) ws.openFolderDialog(null);
  else if (first.value) void ws.scanFolder(first.value);
}
</script>

<template>
  <div class="onboarding">
    <header class="conteudo-cabecalho"><h1>{{ t.groups }}</h1></header>
    <div class="vazio">
      <p class="forte">{{ hasFolder ? t.emptyNeedsScan : t.emptyFolders }}</p>
      <ol class="passos-onboarding">
        <li v-for="(step, i) in steps" :key="i" :class="{ feito: step.done }">
          <span class="passo-n"><Icon v-if="step.done" name="check" /><template v-else>{{ i + 1 }}</template></span>
          <span>{{ step.label }}</span>
        </li>
      </ol>
      <p v-if="ws.roots.value.length" class="meta">
        {{ t.allowedRoots }}: <span class="mono">{{ ws.roots.value.join("  ·  ") }}</span>
      </p>
      <button type="button" class="btn btn-primario" :disabled="!!ws.scanning.value" @click="act">
        <Icon :name="hasFolder ? 'scan-line' : 'folder-plus'" />
        {{ hasFolder ? (ws.scanning.value ? t.scanning : t.scanNow) : t.addFirstFolder }}
      </button>
    </div>
  </div>
</template>
