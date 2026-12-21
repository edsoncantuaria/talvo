<script setup lang="ts">
import { ref } from "vue";

defineProps<{ text: string }>();
const show = ref(false);
</script>

<template>
  <span
    class="dica" @mouseenter="show = true" @mouseleave="show = false"
    @focusin="show = true" @focusout="show = false" @keydown.esc="show = false"
  >
    <slot />
    <span v-if="show && text" class="dica-pop" role="tooltip">{{ text }}</span>
  </span>
</template>
