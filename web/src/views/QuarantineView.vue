<script setup lang="ts">
import { computed, ref } from "vue";
import { bytes } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import InfoTip from "../ui/InfoTip.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();
const filter = ref<"quarantined" | "restored" | "all">("quarantined");
const query = ref("");
const restoring = ref("");

const chips = computed(() => [
  { value: "quarantined" as const, label: t.value.quarantined },
  { value: "restored" as const, label: t.value.restored },
  { value: "all" as const, label: t.value.allGroups },
]);
const rows = computed(() => ws.quarantine.value.filter((i) => {
  if (filter.value !== "all" && i.status !== filter.value) return false;
  return !query.value.trim() || i.originalPath.toLowerCase().includes(query.value.trim().toLowerCase());
}));
const heldBytes = computed(() => ws.quarantine.value.filter((i) => i.status === "quarantined").reduce((s, i) => s + i.size, 0));

function fmt(iso: string): string {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
async function restore(id: string): Promise<void> {
  const item = ws.quarantine.value.find((i) => i.id === id);
  if (!item) return;
  restoring.value = id;
  await ws.restore(item);
  restoring.value = "";
}
</script>

<template>
  <section>
    <header class="conteudo-cabecalho">
      <h1>{{ t.quarantine }}</h1>
      <InfoTip :text="t.infoQuarantine" />
      <span class="meta">{{ bytes(heldBytes, locale) }} {{ t.inQuarantine }}</span>
    </header>
    <div v-if="ws.quarantine.value.length === 0" class="vazio">
      <p>{{ t.emptyQuarantine }}</p>
      <button type="button" class="btn btn-primario" @click="ws.go('groups')"><Icon name="copy" />{{ t.reviewGroups }}</button>
    </div>
    <template v-else>
      <div class="barra-filtro">
        <input v-model="query" type="search" class="busca" :placeholder="t.searchPath" :aria-label="t.searchPath" />
        <button
          v-for="chip in chips" :key="chip.value" type="button" class="chip-filtro"
          :class="{ ativa: filter === chip.value }" :aria-pressed="filter === chip.value" @click="filter = chip.value"
        >
          {{ chip.label }}
        </button>
      </div>
      <ul class="ficha lista-quarentena">
        <li v-for="item in rows" :key="item.id" class="quarentena-item">
          <div class="quarentena-corpo">
            <p class="mono caminho">{{ item.originalPath }}</p>
            <p class="meta">
              {{ bytes(item.size, locale) }} · {{ fmt(item.createdAt) }}
              <span class="selo" :class="item.status === 'restored' ? 'selo-ok' : 'selo-quarantine'">
                {{ item.status === "restored" ? t.restored : t.quarantined }}
              </span>
            </p>
          </div>
          <button
            v-if="item.status === 'quarantined'" type="button" class="btn btn-vazado"
            :disabled="restoring === item.id" @click="restore(item.id)"
          >
            <Icon name="archive-restore" />{{ t.restore }}
          </button>
        </li>
        <li v-if="rows.length === 0" class="quarentena-item meta">{{ t.noMatch }}</li>
      </ul>
    </template>
  </section>
</template>
