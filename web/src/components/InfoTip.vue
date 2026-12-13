<script setup lang="ts">
import { ref } from "vue";

defineProps<{ text: string }>();
const open = ref(false);
</script>

<template>
  <span class="info">
    <button
      type="button" class="info-btn" aria-label="ⓘ" :aria-expanded="open"
      @click="open = !open"
    >
      ⓘ
    </button>
    <span v-if="open" class="info-pop" role="note">{{ text }}</span>
  </span>
</template>
