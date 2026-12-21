<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import Icon from "./Icon.vue";

export interface SelectOption { value: string; label: string }
const props = defineProps<{ modelValue: string; options: SelectOption[]; label: string; block?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);

function current(): string {
  return props.options.find((o) => o.value === props.modelValue)?.label ?? props.modelValue;
}
function items(): HTMLButtonElement[] {
  return [...(root.value?.querySelectorAll<HTMLButtonElement>("[role=option]") ?? [])];
}
async function toggle(): Promise<void> {
  open.value = !open.value;
  if (!open.value) return;
  await nextTick();
  (items().find((i) => i.getAttribute("aria-selected") === "true") ?? items()[0])?.focus();
}
function close(refocus = false): void {
  open.value = false;
  if (refocus) button.value?.focus();
}
function pick(value: string): void {
  emit("update:modelValue", value);
  close(true);
}
function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape" && open.value) { event.stopPropagation(); close(true); return; }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  if (!open.value) { void toggle(); return; }
  const list = items();
  const at = list.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === "ArrowDown" ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
  list[next]?.focus();
}
function outside(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener("mousedown", outside));
onBeforeUnmount(() => document.removeEventListener("mousedown", outside));
</script>

<template>
  <div ref="root" class="seletor" :class="{ bloco: block }" @keydown="onKey">
    <button
      ref="button" type="button" class="seletor-btn" aria-haspopup="listbox"
      :aria-expanded="open" :aria-label="`${label}: ${current()}`" @click="toggle"
    >
      <span>{{ current() }}</span>
      <span class="seletor-seta"><Icon name="chevron-down" /></span>
    </button>
    <ul v-if="open" class="seletor-lista" role="listbox" :aria-label="label">
      <li v-for="option in options" :key="option.value" role="none">
        <button
          type="button" role="option" :aria-selected="option.value === modelValue"
          :class="{ ativa: option.value === modelValue }" @click="pick(option.value)"
        >
          <span>{{ option.label }}</span>
          <Icon v-if="option.value === modelValue" name="check" />
        </button>
      </li>
    </ul>
  </div>
</template>
