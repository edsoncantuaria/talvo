<script setup lang="ts">
import { computed, ref } from "vue";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import UiField from "../ui/UiField.vue";
import UiModal from "../ui/UiModal.vue";
import UiSegment from "../ui/UiSegment.vue";
import UiSelect from "../ui/UiSelect.vue";
import UiSwitch from "../ui/UiSwitch.vue";
import UiTime from "../ui/UiTime.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();
const editing = ws.folderDialog.value?.folder ?? null;
const form = ref({
  label: editing?.label ?? "", path: editing?.path ?? "", rule: editing?.rule ?? "newest",
  preferredPath: editing?.preferredPath ?? "",
  scheduled: (editing?.schedule ?? "none") !== "none",
  frequency: editing && editing.schedule === "weekly" ? "weekly" : "daily",
  scheduleTime: editing?.scheduleTime ?? "03:00", scheduleDay: String(editing?.scheduleDay ?? 1),
  minSize: String(editing?.minSize ?? 0),
});
const error = ref("");
const fieldErrors = ref<{ label?: string; path?: string }>({});
const saving = ref(false);

const MIN_SIZES = [0, 100 * 1024, 1 << 20, 10 << 20, 100 << 20];
function sizeLabel(bytesValue: number): string {
  if (bytesValue === 0) return t.value.anySize;
  const kb = 1024;
  const mb = kb * kb;
  return bytesValue >= mb ? `≥ ${Math.round(bytesValue / mb)} MB` : `≥ ${Math.round(bytesValue / kb)} KB`;
}
const sizeOptions = computed(() => {
  const current = Number(form.value.minSize);
  const values = MIN_SIZES.includes(current) ? MIN_SIZES : [...MIN_SIZES, current];
  return values.map((v) => ({ value: String(v), label: sizeLabel(v) }));
});
const dayOptions = computed(() => Array.from({ length: 7 }, (_, i) => ({
  value: String(i),
  label: new Intl.DateTimeFormat(locale.value, { weekday: "long" }).format(new Date(2026, 11, 13 + i)),
})));
const ruleOptions = computed(() => [
  { value: "newest", label: t.value.ruleNewest },
  { value: "oldest", label: t.value.ruleOldest },
  { value: "preferred", label: t.value.rulePreferred },
]);
const freqOptions = computed(() => [
  { value: "daily", label: t.value.scheduleDaily },
  { value: "weekly", label: t.value.scheduleWeekly },
]);

function validate(): boolean {
  fieldErrors.value = {};
  if (!form.value.label.trim()) fieldErrors.value.label = t.value.errLabel;
  if (!form.value.path.trim().startsWith("/")) fieldErrors.value.path = t.value.errPath;
  return Object.keys(fieldErrors.value).length === 0;
}

async function save(): Promise<void> {
  error.value = "";
  if (!validate()) return;
  saving.value = true;
  try {
    await ws.saveFolder({
      label: form.value.label.trim(), path: form.value.path.trim(), rule: form.value.rule,
      preferredPath: form.value.rule === "preferred" ? form.value.preferredPath.trim() : "",
      schedule: form.value.scheduled ? form.value.frequency : "none",
      scheduleTime: form.value.scheduleTime, scheduleDay: Number(form.value.scheduleDay),
      minSize: Number(form.value.minSize),
    }, editing?.id);
    ws.closeFolderDialog();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
  saving.value = false;
}
</script>

<template>
  <UiModal :title="editing ? t.editFolder : t.addFolder" @close="ws.closeFolderDialog()">
    <form class="formulario" novalidate @submit.prevent="save">
      <p v-if="error" class="aviso aviso-erro" role="alert">{{ error }}</p>
      <UiField :label="t.folderLabel" :error="fieldErrors.label" field-id="f-label">
        <input id="f-label" v-model="form.label" type="text" class="campo" data-autofocus autocomplete="off" />
      </UiField>
      <UiField :label="t.folderPath" :error="fieldErrors.path" :hint="t.pathHint" field-id="f-path">
        <input id="f-path" v-model="form.path" type="text" class="campo mono" autocomplete="off" spellcheck="false" />
        <div v-if="ws.roots.value.length" class="chips-raiz">
          <button
            v-for="root in ws.roots.value" :key="root" type="button" class="chip-filtro mono"
            @click="form.path = root"
          >
            {{ root }}
          </button>
        </div>
      </UiField>
      <UiField :label="t.rule" :hint="t.infoRule">
        <UiSegment v-model="form.rule" :options="ruleOptions" :label="t.rule" />
      </UiField>
      <UiField v-if="form.rule === 'preferred'" :label="t.preferredPath" field-id="f-pref">
        <input id="f-pref" v-model="form.preferredPath" type="text" class="campo mono" autocomplete="off" spellcheck="false" />
      </UiField>
      <div class="secao-form">
        <UiSwitch v-model="form.scheduled" :label="t.schedule" />
        <template v-if="form.scheduled">
          <UiSegment v-model="form.frequency" :options="freqOptions" :label="t.schedule" />
          <div class="duas-colunas">
            <UiField v-if="form.frequency === 'weekly'" :label="t.weekday">
              <UiSelect v-model="form.scheduleDay" :options="dayOptions" :label="t.weekday" block />
            </UiField>
            <UiField :label="t.scheduleTime"><UiTime v-model="form.scheduleTime" :label="t.scheduleTime" /></UiField>
          </div>
        </template>
      </div>
      <UiField :label="t.minSize">
        <UiSelect v-model="form.minSize" :options="sizeOptions" :label="t.minSize" block />
      </UiField>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="ws.closeFolderDialog()">{{ t.cancel }}</button>
        <button type="submit" class="btn btn-primario" :disabled="saving"><Icon name="check" />{{ t.save }}</button>
      </div>
    </form>
  </UiModal>
</template>
