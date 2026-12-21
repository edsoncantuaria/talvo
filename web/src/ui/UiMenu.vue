<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import Icon from "./Icon.vue";

export interface MenuItem { label: string; icon?: string; danger?: boolean; run: () => void }
defineProps<{ items: MenuItem[]; label: string }>();
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);

async function toggle(): Promise<void> {
  open.value = !open.value;
  if (!open.value) return;
  await nextTick();
  root.value?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
}
function choose(item: MenuItem): void {
  open.value = false;
  trigger.value?.focus();
  item.run();
}
function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape" && open.value) { event.stopPropagation(); open.value = false; trigger.value?.focus(); return; }
  if (!open.value || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
  event.preventDefault();
  const list = [...(root.value?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
  const at = list.indexOf(document.activeElement as HTMLElement);
  list[(at + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]?.focus();
}
function outside(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener("mousedown", outside));
onBeforeUnmount(() => document.removeEventListener("mousedown", outside));
</script>

<template>
  <span ref="root" class="menu-wrap" @keydown="onKey">
    <button
      ref="trigger" type="button" class="btn btn-vazado btn-icone" aria-haspopup="menu"
      :aria-expanded="open" :aria-label="label" @click="toggle"
    >
      <Icon name="ellipsis" />
    </button>
    <span v-if="open" class="menu-pop" role="menu">
      <button
        v-for="item in items" :key="item.label" type="button" role="menuitem"
        :class="{ perigo: item.danger }" @click="choose(item)"
      >
        <Icon v-if="item.icon" :name="item.icon" />{{ item.label }}
      </button>
    </span>
  </span>
</template>
