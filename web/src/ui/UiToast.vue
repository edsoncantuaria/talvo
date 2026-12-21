<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { useCtx } from "../context";
import Icon from "./Icon.vue";

defineProps<{ text: string; actionLabel?: string }>();
const emit = defineEmits<{ close: []; action: [] }>();
const { t } = useCtx();
let timer: number | undefined;
onMounted(() => { timer = window.setTimeout(() => emit("close"), 9000); });
onBeforeUnmount(() => window.clearTimeout(timer));
</script>

<template>
  <div class="toast-flutuante" role="status">
    <span>{{ text }}</span>
    <button v-if="actionLabel" type="button" class="link" @click="emit('action')">{{ actionLabel }}</button>
    <button type="button" class="toast-fechar" :aria-label="t.close" @click="emit('close')"><Icon name="x" /></button>
  </div>
</template>
