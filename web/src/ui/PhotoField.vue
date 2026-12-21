<script setup lang="ts">
import { ref } from "vue";
import { useCtx } from "../context";
import Icon from "./Icon.vue";

const props = defineProps<{ modelValue: string; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const { t } = useCtx();
const input = ref<HTMLInputElement | null>(null);
const error = ref("");
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg", "image/webp"];

function onFile(event: Event): void {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = "";
  if (!file) return;
  if (!TYPES.includes(file.type)) { error.value = t.value.photoType; return; }
  if (file.size > MAX_BYTES) { error.value = t.value.photoSize; return; }
  error.value = "";
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onerror = () => { error.value = t.value.photoType; URL.revokeObjectURL(url); };
  img.onload = () => {
    const scale = Math.min(1, 600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    emit("update:modelValue", canvas.toDataURL("image/jpeg", 0.88));
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
</script>

<template>
  <div class="foto-campo">
    <img v-if="props.modelValue" :src="props.modelValue" :alt="label" />
    <div v-else class="foto-vazia" aria-hidden="true"><Icon name="building-2" /></div>
    <div class="foto-corpo">
      <div class="foto-acoes">
        <button type="button" class="btn btn-vazado btn-pequeno" @click="input?.click()">
          <Icon name="plus" />{{ props.modelValue ? t.changePhoto : t.choosePhoto }}
        </button>
        <button
          v-if="props.modelValue" type="button" class="btn btn-vazado btn-pequeno"
          @click="emit('update:modelValue', '')"
        >
          {{ t.removePhoto }}
        </button>
      </div>
      <p class="meta">{{ t.photoHint }}</p>
      <p v-if="error" class="erro-campo" role="alert">{{ error }}</p>
    </div>
    <input
      ref="input" type="file" accept="image/png,image/jpeg,image/webp"
      class="arquivo-oculto" tabindex="-1" aria-hidden="true" @change="onFile"
    />
  </div>
</template>
