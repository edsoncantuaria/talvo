<script setup lang="ts">
import Icon from "./Icon.vue";
import { ref } from "vue";

export interface SelectOption { value: string; label: string }
const props = defineProps<{ modelValue: string; options: SelectOption[]; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const open = ref(false);

function current(): string {
  return props.options.find((o) => o.value === props.modelValue)?.label ?? props.modelValue;
}
function pick(value: string): void {
  emit("update:modelValue", value);
  open.value = false;
}
</script>

<template>
  <div class="seletor">
    <button
      type="button" class="seletor-btn" aria-haspopup="listbox"
      :aria-expanded="open" :aria-label="label" @click="open = !open"
    >
      <span>{{ current() }}</span>
      <span class="seletor-seta" aria-hidden="true"><Icon name="chevron" /></span>
    </button>
    <ul v-if="open" class="seletor-lista" role="listbox" :aria-label="label">
      <li v-for="option in options" :key="option.value">
        <button
          type="button" role="option" :aria-selected="option.value === modelValue"
          :class="{ ativa: option.value === modelValue }" @click="pick(option.value)"
        >
          {{ option.label }}
        </button>
      </li>
    </ul>
  </div>
</template>
