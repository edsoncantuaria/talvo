<script setup lang="ts">
defineProps<{ modelValue: boolean; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
</script>

<template>
  <button
    type="button" class="chave-linha" role="switch" :aria-checked="modelValue"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="chave" :class="{ ligada: modelValue }"><span class="chave-bola" /></span>
    <span>{{ label }}</span>
  </button>
</template>
