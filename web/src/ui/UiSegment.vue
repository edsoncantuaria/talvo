<script setup lang="ts">
import type { SelectOption } from "./UiSelect.vue";

const props = defineProps<{ modelValue: string; options: SelectOption[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

function move(step: number, event: KeyboardEvent): void {
  const at = props.options.findIndex((o) => o.value === props.modelValue);
  const next = props.options[(at + step + props.options.length) % props.options.length];
  if (!next) return;
  event.preventDefault();
  emit("update:modelValue", next.value);
  const group = (event.currentTarget as HTMLElement).parentElement;
  requestAnimationFrame(() => group?.querySelector<HTMLElement>("[aria-checked=true]")?.focus());
}
</script>

<template>
  <div class="segmento" role="radiogroup" :aria-label="label">
    <button
      v-for="option in options" :key="option.value" type="button" role="radio"
      :aria-checked="option.value === modelValue" :tabindex="option.value === modelValue ? 0 : -1"
      :class="{ ativa: option.value === modelValue }"
      @click="emit('update:modelValue', option.value)"
      @keydown.right="move(1, $event)" @keydown.down="move(1, $event)"
      @keydown.left="move(-1, $event)" @keydown.up="move(-1, $event)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
