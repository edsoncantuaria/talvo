<script setup lang="ts">
import { bytes } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();

function fmt(iso: string): string {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}
function download(path: string): void { location.href = path; }
</script>

<template>
  <section v-if="ws.report.value">
    <header class="conteudo-cabecalho">
      <h1>{{ t.report }}</h1>
      <span class="espaco" />
      <button type="button" class="btn btn-primario" @click="download('/api/export/report.csv')">
        <Icon name="download" />{{ t.exportReport }}
      </button>
    </header>
    <dl class="resumo-lista">
      <div><dt>{{ t.recoverable }}</dt><dd class="mono">{{ bytes(ws.report.value.totals.wasted, locale) }}</dd></div>
      <div><dt>{{ t.inQuarantine }}</dt><dd class="mono verde">{{ bytes(ws.report.value.totals.quarantinedBytes, locale) }}</dd></div>
      <div><dt>{{ t.foundTotal }}</dt><dd class="mono">{{ bytes(ws.report.value.totals.found, locale) }}</dd></div>
      <div><dt>{{ t.scansDone }}</dt><dd class="mono">{{ ws.report.value.totals.scans }}</dd></div>
    </dl>
    <h2>{{ t.history }}</h2>
    <div v-if="ws.report.value.history.length === 0" class="vazio vazio-pequeno">
      <p>{{ t.emptyHistory }}</p>
      <button type="button" class="btn btn-vazado" @click="ws.go('folders')"><Icon name="scan-line" />{{ t.scanNow }}</button>
    </div>
    <div v-else class="tabela-wrap">
      <table class="tabela">
        <thead>
          <tr>
            <th>{{ t.folderLabel }}</th><th>{{ t.lastScan }}</th><th>{{ t.trigger }}</th>
            <th class="num">{{ t.scannedFiles }}</th><th class="num">{{ t.groups }}</th><th class="num">{{ t.recoverable }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in ws.report.value.history" :key="row.id">
            <td>{{ row.folderLabel }}</td><td>{{ fmt(row.startedAt) }}</td>
            <td>{{ row.triggerKind === "scheduled" ? t.triggerScheduled : t.triggerManual }}</td>
            <td class="num">{{ row.scanned }}</td><td class="num">{{ row.groupsCount }}</td>
            <td class="num forte">{{ bytes(row.wastedBytes, locale) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
