<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { Company, UserInfo } from "./api";
import { api } from "./api";
import AuthView from "./components/AuthView.vue";
import Landing from "./components/Landing.vue";
import Panel from "./components/Panel.vue";
import { provideCtx } from "./context";
import { LANGS, MESSAGES } from "./i18n";
import type { Lang } from "./i18n";

type View = "landing" | "login" | "register" | "forgot" | "reset" | "panel";
const lang = ref<Lang>((localStorage.getItem("talvo-lang") as Lang) || "pt");
const t = computed(() => MESSAGES[lang.value]);
const locale = computed(() => LANGS.find((l) => l.code === lang.value)?.locale ?? "pt-BR");
provideCtx(t, locale);

const company = ref<Company | null>(null);
const view = ref<View>("landing");
const resetToken = new URLSearchParams(location.search).get("reset") ?? "";

function setLang(value: string): void {
  lang.value = value as Lang;
  localStorage.setItem("talvo-lang", value);
  document.documentElement.lang = locale.value;
}
function enter(_user: UserInfo, next: Company): void {
  company.value = next;
  view.value = "panel";
}
async function logout(): Promise<void> {
  await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => undefined);
  company.value = null;
  view.value = "landing";
}
function afterReset(): void {
  history.replaceState(null, "", location.pathname);
  view.value = "login";
}

onMounted(async () => {
  document.documentElement.lang = locale.value;
  document.title = t.value.docTitle;
  if (resetToken) { view.value = "reset"; return; }
  try {
    const data = await api<{ user: UserInfo | null; company: Company | null }>("/api/auth/me");
    if (data.user && data.company) enter(data.user, data.company);
  } catch { /* landing */ }
});
</script>

<template>
  <Landing
    v-if="view === 'landing'" :lang="lang" @start="view = 'register'"
    @login="view = 'login'" @lang="setLang"
  />
  <AuthView
    v-else-if="view !== 'panel'" :mode="view" :reset-token="resetToken" :lang="lang"
    @mode="view = $event" @back="view = 'landing'" @lang="setLang" @done="enter" @reset="afterReset"
  />
  <Panel
    v-else-if="company" :company="company" :lang="lang"
    @company="company = $event" @lang="setLang" @logout="logout"
  />
</template>
