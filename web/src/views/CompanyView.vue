<script setup lang="ts">
import { ref } from "vue";
import type { Company } from "../api";
import { api } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import PhotoField from "../ui/PhotoField.vue";
import UiField from "../ui/UiField.vue";
import { useWorkspace } from "../wsContext";

const props = defineProps<{ company: Company }>();
const emit = defineEmits<{ company: [company: Company] }>();
const { t } = useCtx();
const ws = useWorkspace();
const name = ref(props.company.name);
const logo = ref(props.company.logo);
const nameError = ref("");

function downloadBackup(): void { location.href = "/api/export/backup.json"; }

async function save(): Promise<void> {
  nameError.value = "";
  if (name.value.trim().length < 2) { nameError.value = t.value.errCompanyName; return; }
  await ws.guard(async () => {
    const data = await api<{ company: Company }>("/api/company", {
      method: "PATCH", body: JSON.stringify({ name: name.value.trim(), logo: logo.value }),
    });
    emit("company", data.company);
    ws.notify(t.value.saved);
  });
}
</script>

<template>
  <section>
    <header class="conteudo-cabecalho"><h1>{{ t.company }}</h1></header>
    <form class="formulario" novalidate @submit.prevent="save">
      <UiField :label="t.companyName" :error="nameError" field-id="c-name">
        <input id="c-name" v-model="name" type="text" class="campo" autocomplete="organization" />
      </UiField>
      <UiField :label="t.logo"><PhotoField v-model="logo" :label="name" /></UiField>
      <div><button type="submit" class="btn btn-primario"><Icon name="check" />{{ t.save }}</button></div>
    </form>
    <div class="ficha bloco-backup">
      <h2>{{ t.backupTitle }}</h2>
      <p class="meta">{{ t.backupBody }}</p>
      <button type="button" class="btn btn-vazado" @click="downloadBackup">
        <Icon name="download" />{{ t.backupDownload }}
      </button>
    </div>
  </section>
</template>
