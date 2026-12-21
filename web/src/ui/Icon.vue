<script setup lang="ts">
import { computed } from "vue";

const files = import.meta.glob("../assets/icons/*.svg", {
  query: "?raw", import: "default", eager: true,
}) as Record<string, string>;
const props = defineProps<{ name: string }>();
const svg = computed(() => files[`../assets/icons/${props.name}.svg`] ?? "");
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- SVG do pacote lucide-static embutido, nunca entrada do usuário -->
  <span class="icon" aria-hidden="true" v-html="svg" />
</template>
