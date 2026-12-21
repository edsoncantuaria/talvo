<script setup lang="ts">
import Icon from "./Icon.vue";

defineProps<{ modelValue: boolean; label: string; hideLabel?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button
    type="button" class="check-linha" role="checkbox" :aria-checked="modelValue"
    :aria-label="hideLabel ? label : undefined" @click="emit('update:modelValue', !modelValue)"
  >
    <span class="check" :class="{ marcado: modelValue }"><Icon v-if="modelValue" name="check" /></span>
    <span v-if="!hideLabel">{{ label }}</span>
  </button>
</template>
