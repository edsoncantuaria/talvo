<script setup lang="ts">
defineProps<{ label: string; error?: string; hint?: string; fieldId?: string }>();
</script>

<template>
  <div class="campo-wrap" :class="{ 'com-erro': !!error }">
    <label v-if="fieldId" :for="fieldId" class="rotulo-campo">{{ label }}</label>
    <span v-else class="rotulo-campo">{{ label }}</span>
    <slot />
    <p v-if="hint && !error" class="meta">{{ hint }}</p>
    <p v-if="error" class="erro-campo" role="alert">{{ error }}</p>
  </div>
</template>
