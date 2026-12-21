<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { Company } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import LanguagePicker from "../ui/LanguagePicker.vue";
import UiToast from "../ui/UiToast.vue";
import BillingView from "../views/BillingView.vue";
import CompanyView from "../views/CompanyView.vue";
import FolderModal from "../views/FolderModal.vue";
import FoldersView from "../views/FoldersView.vue";
import GroupsView from "../views/GroupsView.vue";
import QuarantineView from "../views/QuarantineView.vue";
import ReportView from "../views/ReportView.vue";
import { createWorkspace } from "../workspace";
import type { Tab } from "../workspace";
import { provideWorkspace } from "../wsContext";
import Sidebar from "./Sidebar.vue";

const props = defineProps<{ company: Company; lang: string }>();
const emit = defineEmits<{ company: [company: Company]; lang: [value: string]; logout: [] }>();
const { t, locale } = useCtx();
const ws = createWorkspace(t, locale);
provideWorkspace(ws);

const collapsed = ref(localStorage.getItem("talvo-rail") === "1");
const bottom = computed<{ tab: Tab; label: string; icon: string }[]>(() => [
  { tab: "groups", label: t.value.groups, icon: "copy" },
  { tab: "folders", label: t.value.folders, icon: "folder-open" },
  { tab: "quarantine", label: t.value.quarantine, icon: "archive-restore" },
  { tab: "report", label: t.value.report, icon: "piggy-bank" },
  { tab: "billing", label: t.value.billing, icon: "receipt" },
  { tab: "company", label: t.value.company, icon: "building-2" },
]);

function toggleRail(): void {
  collapsed.value = !collapsed.value;
  localStorage.setItem("talvo-rail", collapsed.value ? "1" : "0");
}
function toastAction(): void {
  ws.toast.value?.action?.run();
  ws.toast.value = null;
}

onMounted(() => { void ws.guard(ws.refresh); });
</script>

<template>
  <div class="casca">
    <Sidebar
      :tab="ws.tab.value" :collapsed="collapsed" :company="props.company" :lang="lang"
      @go="ws.go" @toggle="toggleRail" @lang="emit('lang', $event)" @logout="emit('logout')"
    />
    <main class="conteudo">
      <div class="topo-mobile">
        <span class="marca-selo"><Icon name="files" /></span>
        <strong>Talvo</strong>
        <span class="espaco" />
        <LanguagePicker :value="lang" @change="emit('lang', $event)" />
        <button type="button" class="btn btn-vazado btn-icone" :aria-label="t.logout" @click="emit('logout')">
          <Icon name="log-out" />
        </button>
      </div>
      <p v-if="ws.error.value" class="aviso aviso-erro" role="alert">{{ ws.error.value }}</p>
      <template v-if="ws.loaded.value">
        <GroupsView v-if="ws.tab.value === 'groups'" />
        <FoldersView v-else-if="ws.tab.value === 'folders'" />
        <QuarantineView v-else-if="ws.tab.value === 'quarantine'" />
        <ReportView v-else-if="ws.tab.value === 'report'" />
        <BillingView v-else-if="ws.tab.value === 'billing'" />
        <CompanyView v-else :company="props.company" @company="emit('company', $event)" />
      </template>
      <p v-else-if="!ws.error.value" class="meta carregando" role="status">{{ t.loading }}</p>
    </main>
    <nav class="barra-inferior sobre-petroleo" :aria-label="t.menu">
      <button
        v-for="(d, i) in bottom" :key="d.tab" type="button" class="destino" :class="{ ativa: ws.tab.value === d.tab }"
        :aria-label="d.label" :aria-current="ws.tab.value === d.tab ? 'page' : undefined" @click="ws.go(d.tab)"
      >
        <Icon :name="d.icon" /><span>{{ t.navShort[i] }}</span>
      </button>
    </nav>
    <FolderModal v-if="ws.folderDialog.value" />
    <UiToast
      v-if="ws.toast.value" :key="ws.toast.value.text" :text="ws.toast.value.text"
      :action-label="ws.toast.value.action?.label" @close="ws.toast.value = null" @action="toastAction"
    />
  </div>
</template>
