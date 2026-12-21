<script setup lang="ts">
import { computed, ref } from "vue";
import { bytes } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import UiSegment from "../ui/UiSegment.vue";

const { t, locale } = useCtx();
const SIZE = 4_820_000;
const copies = [
  { path: "/srv/empresa/contratos/contrato-2026.pdf", date: new Date(2026, 10, 2) },
  { path: "/srv/empresa/backup/contrato-2026 (1).pdf", date: new Date(2026, 11, 1) },
  { path: "/srv/empresa/arquivo/contrato-2026-final.pdf", date: new Date(2026, 9, 5) },
];
const rule = ref("newest");
const moved = ref(false);

const keptIndex = computed(() => {
  const times = copies.map((c) => c.date.getTime());
  return times.indexOf(rule.value === "newest" ? Math.max(...times) : Math.min(...times));
});
const options = computed(() => [
  { value: "newest", label: t.value.ruleNewest },
  { value: "oldest", label: t.value.ruleOldest },
]);
const recovered = computed(() => (moved.value ? SIZE * (copies.length - 1) : 0));
const ruler = computed(() => (moved.value ? 100 : 0));
const fmt = (d: Date): string => new Intl.DateTimeFormat(locale.value, { dateStyle: "medium" }).format(d);
</script>

<template>
  <figure class="prova ficha" :aria-label="t.proofLabel">
    <figcaption class="prova-cabecalho">
      <Icon name="files" />
      <strong>contrato-2026.pdf</strong>
      <span class="meta">{{ bytes(SIZE, locale) }} × {{ copies.length }} {{ t.copies }}</span>
      <span class="selo selo-quarantine">{{ t.proofSample }}</span>
    </figcaption>
    <div class="prova-regra">
      <span class="rotulo-campo">{{ t.rule }}</span>
      <UiSegment v-model="rule" :options="options" :label="t.rule" />
    </div>
    <ul class="prova-lista">
      <li
        v-for="(copy, i) in copies" :key="copy.path" class="ficha-copia-prova"
        :class="{ mantida: i === keptIndex, saiu: moved && i !== keptIndex }"
      >
        <span class="mono caminho">{{ copy.path }}</span>
        <span class="meta">{{ fmt(copy.date) }}</span>
        <span v-if="i === keptIndex" class="selo selo-keep">{{ t.keep }}</span>
        <span v-else-if="moved" class="selo selo-quarantine">{{ t.quarantined }}</span>
      </li>
    </ul>
    <div class="prova-pe">
      <div class="prova-economia">
        <div class="regua" aria-hidden="true">
          <span class="regua-seg livre regua-assenta" :style="{ width: `${ruler}%` }" />
        </div>
        <p class="prova-total">
          <strong class="mono">{{ bytes(recovered, locale) }}</strong> {{ t.proofRecovered }}
        </p>
      </div>
      <button type="button" class="btn btn-vazado" :aria-pressed="moved" @click="moved = !moved">
        <Icon :name="moved ? 'undo-2' : 'archive'" />{{ moved ? t.proofRestore : t.moveToQuarantine }}
      </button>
    </div>
  </figure>
</template>
