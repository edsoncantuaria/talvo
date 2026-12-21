<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import flagBr from "../assets/flags/br.svg";
import flagUs from "../assets/flags/us.svg";
import flagEs from "../assets/flags/es.svg";
import { useCtx } from "../context";
import Icon from "./Icon.vue";
import UiTip from "./UiTip.vue";

const props = defineProps<{ value: string }>();
const emit = defineEmits<{ change: [value: string] }>();
const { t } = useCtx();

const options = [
  { value: "pt", name: "Português (Brasil)", flag: flagBr },
  { value: "en", name: "English (US)", flag: flagUs },
  { value: "es", name: "Español (España)", flag: flagEs },
];
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const current = computed(() => options.find((o) => o.value === props.value) ?? options[0]);

function outside(event: MouseEvent): void {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false;
}
function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") open.value = false;
}
onMounted(() => {
  document.addEventListener("mousedown", outside);
  document.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => {
  document.removeEventListener("mousedown", outside);
  document.removeEventListener("keydown", onKey);
});
function pick(value: string): void {
  emit("change", value);
  open.value = false;
}
</script>

<template>
  <div ref="root" class="lang-picker">
    <button
      type="button" class="lang-btn" :aria-label="`${t.language}: ${current?.name}`"
      aria-haspopup="listbox" :aria-expanded="open" @click="open = !open"
    >
      <img class="lang-flag" :src="current?.flag" alt="" />
      <Icon name="chevron-down" />
    </button>
    <div v-if="open" class="lang-menu" role="listbox" :aria-label="t.language">
      <UiTip v-for="o in options" :key="o.value" :text="o.name">
        <button
          type="button" role="option" :aria-selected="o.value === value"
          :aria-label="o.name" class="lang-opt" :class="{ active: o.value === value }"
          @click="pick(o.value)"
        >
          <img class="lang-flag" :src="o.flag" alt="" />
        </button>
      </UiTip>
    </div>
  </div>
</template>
