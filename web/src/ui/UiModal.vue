<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue";
import { useCtx } from "../context";
import Icon from "./Icon.vue";

defineProps<{ title: string; alert?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useCtx();
const box = ref<HTMLElement | null>(null);
const titleId = `modal-${Math.random().toString(36).slice(2, 8)}`;
let opener: HTMLElement | null = null;

const FOCUSABLE = "button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex='-1'])";

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") { event.stopPropagation(); emit("close"); return; }
  if (event.key !== "Tab" || !box.value) return;
  const items = [...box.value.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = items[0]; const last = items[items.length - 1];
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
}

onMounted(async () => {
  opener = document.activeElement as HTMLElement | null;
  await nextTick();
  const target = box.value?.querySelector<HTMLElement>("[data-autofocus]")
    ?? box.value?.querySelector<HTMLElement>(".modal-corpo " + FOCUSABLE.split(", ").join(", .modal-corpo "))
    ?? box.value;
  target?.focus();
});
onUnmounted(() => opener?.focus?.());
</script>

<template>
  <Teleport to="body">
    <div class="modal-fundo" @mousedown.self="emit('close')">
      <div
        ref="box" class="modal" :role="alert ? 'alertdialog' : 'dialog'" aria-modal="true"
        :aria-labelledby="titleId" tabindex="-1" @keydown="onKey"
      >
        <div class="modal-cabecalho">
          <h2 :id="titleId">{{ title }}</h2>
          <button type="button" class="btn-fechar" :aria-label="t.close" @click="emit('close')">
            <Icon name="x" />
          </button>
        </div>
        <div class="modal-corpo"><slot /></div>
      </div>
    </div>
  </Teleport>
</template>
