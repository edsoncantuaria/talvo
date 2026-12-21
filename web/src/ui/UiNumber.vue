<script setup lang="ts">
import Icon from "./Icon.vue";

const props = defineProps<{ modelValue: number; min: number; max: number; label: string; suffix?: string }>();
const emit = defineEmits<{ "update:modelValue": [value: number] }>();

function step(delta: number): void {
  emit("update:modelValue", Math.min(props.max, Math.max(props.min, props.modelValue + delta)));
}
</script>

<template>
  <div
    class="numero" role="spinbutton" tabindex="0" :aria-label="label" :aria-valuemin="min"
    :aria-valuemax="max" :aria-valuenow="modelValue"
    @keydown.up.prevent="step(1)" @keydown.down.prevent="step(-1)"
  >
    <button type="button" tabindex="-1" :aria-label="`${label} −`" :disabled="modelValue <= min" @click="step(-1)">
      <Icon name="chevron-left" />
    </button>
    <output class="mono">{{ modelValue }}{{ suffix ?? "" }}</output>
    <button type="button" tabindex="-1" :aria-label="`${label} +`" :disabled="modelValue >= max" @click="step(1)">
      <Icon name="chevron-right" />
    </button>
  </div>
</template>
