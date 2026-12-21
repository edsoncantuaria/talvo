<script setup lang="ts">
import { ref } from "vue";
import Icon from "./Icon.vue";

defineProps<{ title: string }>();
const open = ref(false);
const id = `disc-${Math.random().toString(36).slice(2, 8)}`;
</script>

<template>
  <div class="discurso">
    <button type="button" class="discurso-btn" :aria-expanded="open" :aria-controls="id" @click="open = !open">
      <span>{{ title }}</span>
      <span class="discurso-seta" :class="{ aberta: open }"><Icon name="chevron-down" /></span>
    </button>
    <div v-if="open" :id="id" class="discurso-painel"><slot /></div>
  </div>
</template>
