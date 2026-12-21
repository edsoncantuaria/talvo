<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useCtx } from "../context";
import Icon from "./Icon.vue";

const props = defineProps<{ modelValue: string; label: string }>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const { t } = useCtx();
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const minutes = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
const hh = computed(() => props.modelValue.split(":")[0] ?? "03");
const mm = computed(() => props.modelValue.split(":")[1] ?? "00");

function setHour(h: string): void { emit("update:modelValue", `${h}:${mm.value}`); }
function setMinute(m: string): void { emit("update:modelValue", `${hh.value}:${m}`); open.value = false; }
function outside(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener("mousedown", outside));
onBeforeUnmount(() => document.removeEventListener("mousedown", outside));
</script>

<template>
  <div ref="root" class="hora-campo" @keydown.esc.stop="open = false">
    <button
      type="button" class="seletor-btn" aria-haspopup="dialog" :aria-expanded="open"
      :aria-label="`${label}: ${modelValue}`" @click="open = !open"
    >
      <span class="mono">{{ modelValue }}</span>
      <span class="seletor-seta"><Icon name="clock" /></span>
    </button>
    <div v-if="open" class="hora-pop" role="dialog" :aria-label="label">
      <p class="hora-rotulo">{{ t.hour }}</p>
      <div class="hora-col">
        <button
          v-for="h in hours" :key="h" type="button" class="hora-op"
          :class="{ ativa: h === hh }" :aria-pressed="h === hh" @click="setHour(h)"
        >
          {{ h }}
        </button>
      </div>
      <p class="hora-rotulo">{{ t.minute }}</p>
      <div class="hora-col">
        <button
          v-for="m in minutes" :key="m" type="button" class="hora-op"
          :class="{ ativa: m === mm }" :aria-pressed="m === mm" @click="setMinute(m)"
        >
          {{ m }}
        </button>
      </div>
    </div>
  </div>
</template>
