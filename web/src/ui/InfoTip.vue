<script setup lang="ts">
import { ref } from "vue";
import { useCtx } from "../context";
import Icon from "./Icon.vue";

defineProps<{ text: string }>();
const { t } = useCtx();
const open = ref(false);
</script>

<template>
  <span class="dica" @mouseleave="open = false" @focusout="open = false" @keydown.esc="open = false">
    <button
      type="button" class="info-btn" :aria-label="t.info" :aria-expanded="open"
      @click="open = !open" @mouseenter="open = true"
    >
      <Icon name="info" />
    </button>
    <span v-if="open" class="dica-pop" role="note">{{ text }}</span>
  </span>
</template>
