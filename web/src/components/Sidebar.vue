<script setup lang="ts">
import { computed } from "vue";
import type { Company } from "../api";
import { useCtx } from "../context";
import type { Tab } from "../workspace";
import Icon from "../ui/Icon.vue";
import LanguagePicker from "../ui/LanguagePicker.vue";
import UiTip from "../ui/UiTip.vue";

defineProps<{ tab: Tab; collapsed: boolean; company: Company; lang: string }>();
const emit = defineEmits<{ go: [tab: Tab]; toggle: []; lang: [value: string]; logout: [] }>();
const { t } = useCtx();

const destinations = computed<{ tab: Tab; label: string; icon: string }[]>(() => [
  { tab: "groups", label: t.value.groups, icon: "copy" },
  { tab: "folders", label: t.value.folders, icon: "folder-open" },
  { tab: "quarantine", label: t.value.quarantine, icon: "archive-restore" },
  { tab: "report", label: t.value.report, icon: "piggy-bank" },
  { tab: "billing", label: t.value.billing, icon: "receipt" },
  { tab: "company", label: t.value.company, icon: "building-2" },
]);
</script>

<template>
  <aside class="trilho sobre-petroleo" :class="{ colapsado: collapsed }">
    <button type="button" class="trilho-marca" :aria-label="`Talvo — ${t.groups}`" @click="emit('go', 'groups')">
      <img v-if="company.logo" :src="company.logo" :alt="company.name" class="marca-logo" />
      <span v-else class="marca-selo"><Icon name="files" /></span>
      <span v-if="!collapsed" class="trilho-nome">Talvo</span>
    </button>
    <p v-if="!collapsed" class="trilho-empresa">{{ company.name }}</p>
    <nav class="trilho-destinos" :aria-label="t.menu">
      <UiTip v-for="d in destinations" :key="d.tab" :text="collapsed ? d.label : ''">
        <button
          type="button" class="destino" :class="{ ativa: tab === d.tab }"
          :aria-label="d.label" :aria-current="tab === d.tab ? 'page' : undefined" @click="emit('go', d.tab)"
        >
          <Icon :name="d.icon" /><span v-if="!collapsed">{{ d.label }}</span>
        </button>
      </UiTip>
    </nav>
    <div class="trilho-pe">
      <LanguagePicker :value="lang" @change="emit('lang', $event)" />
      <UiTip :text="collapsed ? t.logout : ''">
        <button type="button" class="destino" :aria-label="t.logout" @click="emit('logout')">
          <Icon name="log-out" /><span v-if="!collapsed">{{ t.logout }}</span>
        </button>
      </UiTip>
      <UiTip :text="collapsed ? t.expand : ''">
        <button
          type="button" class="btn-colapso" :aria-label="collapsed ? t.expand : t.collapse"
          :aria-pressed="collapsed" @click="emit('toggle')"
        >
          <Icon :name="collapsed ? 'panel-left-open' : 'panel-left-close'" />
        </button>
      </UiTip>
    </div>
  </aside>
</template>
