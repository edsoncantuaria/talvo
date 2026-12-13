<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { Company, UserInfo } from "./api";
import { api } from "./api";
import { LANGS, MESSAGES } from "./i18n";
import type { Lang } from "./i18n";
import Landing from "./components/Landing.vue";
import Panel from "./components/Panel.vue";
import UiSelect from "./components/UiSelect.vue";

const lang = ref<Lang>((localStorage.getItem("talvo-lang") as Lang) || "pt");
const t = computed(() => MESSAGES[lang.value]);
const locale = computed(() => LANGS.find((l) => l.code === lang.value)?.locale ?? "pt-BR");
const user = ref<UserInfo | null>(null);
const company = ref<Company | null>(null);
const view = ref<"landing" | "login" | "register" | "forgot" | "reset" | "panel">("landing");
const error = ref("");
const notice = ref("");
const form = ref({ name: "", email: "", password: "", companyName: "" });
const resetToken = new URLSearchParams(location.search).get("reset") ?? "";

function setLang(value: string): void {
  lang.value = value as Lang;
  localStorage.setItem("talvo-lang", value);
  document.documentElement.lang = locale.value;
}

async function guard(fn: () => Promise<void>): Promise<void> {
  error.value = "";
  try { await fn(); } catch (err) { error.value = err instanceof Error ? err.message : String(err); }
}

async function submitAuth(): Promise<void> {
  await guard(async () => {
    const path = view.value === "register" ? "/api/auth/register" : "/api/auth/login";
    const data = await api<{ user: UserInfo; company: Company }>(path, {
      method: "POST", body: JSON.stringify(form.value),
    });
    user.value = data.user;
    company.value = data.company;
    view.value = "panel";
  });
}

async function submitForgot(): Promise<void> {
  await guard(async () => {
    const data = await api<{ message: string }>("/api/auth/forgot", {
      method: "POST", body: JSON.stringify({ email: form.value.email }),
    });
    notice.value = data.message;
  });
}

async function submitReset(): Promise<void> {
  await guard(async () => {
    await api("/api/auth/reset", {
      method: "POST",
      body: JSON.stringify({ token: resetToken, password: form.value.password }),
    });
    history.replaceState(null, "", location.pathname);
    view.value = "login";
  });
}

async function logout(): Promise<void> {
  await api("/api/auth/logout", { method: "POST", body: "{}" }).catch(() => undefined);
  user.value = null;
  company.value = null;
  view.value = "landing";
}

onMounted(async () => {
  document.documentElement.lang = locale.value;
  if (resetToken) { view.value = "reset"; return; }
  try {
    const data = await api<{ user: UserInfo | null; company: Company | null }>("/api/auth/me");
    if (data.user && data.company) {
      user.value = data.user;
      company.value = data.company;
      view.value = "panel";
    }
  } catch { /* landing */ }
});
</script>

<template>
  <div class="app">
    <header class="topo">
      <button type="button" class="marca" @click="view = user ? 'panel' : 'landing'">
        <img v-if="company?.logo" :src="company.logo" :alt="company.name" class="marca-logo" />
        <span v-else class="marca-selo" aria-hidden="true">Tv</span>
        <span class="marca-nome">Talvo</span>
        <span v-if="company" class="marca-empresa">{{ company.name }}</span>
      </button>
      <span class="espaco" />
      <UiSelect
        :model-value="lang" label="Idioma / Language / Idioma"
        :options="LANGS.map((l) => ({ value: l.code, label: l.label }))"
        @update:model-value="setLang"
      />
      <button v-if="user" type="button" class="btn btn-vazado btn-pequeno" @click="logout">{{ t.logout }}</button>
      <button v-else-if="view === 'landing'" type="button" class="btn btn-fantasma-claro btn-pequeno" @click="view = 'login'">{{ t.haveAccount }}</button>
    </header>

    <Landing
      v-if="view === 'landing'" :t="t" :locale="locale"
      @start="view = 'register'" @login="view = 'login'"
    />

    <main v-else-if="view !== 'panel'" class="auth">
      <h1>{{ view === 'register' ? t.register : view === 'forgot' ? t.forgot : view === 'reset' ? t.resetTitle : t.login }}</h1>
      <p v-if="error" class="aviso aviso-erro" role="alert">{{ error }}</p>
      <p v-if="notice" class="aviso aviso-ok" role="status">{{ notice }}</p>
      <div class="formulario">
        <label v-if="view === 'register'">{{ t.name }}<input v-model="form.name" type="text" autocomplete="name" /></label>
        <label v-if="view === 'register'">{{ t.companyName }}<input v-model="form.companyName" type="text" autocomplete="organization" /></label>
        <label v-if="view !== 'reset'">{{ t.email }}<input v-model="form.email" type="email" autocomplete="email" /></label>
        <label v-if="view !== 'forgot'">
          {{ view === 'reset' ? t.newPassword : t.password }}
          <input v-model="form.password" type="password" :autocomplete="view === 'login' ? 'current-password' : 'new-password'" />
        </label>
        <button v-if="view === 'forgot'" type="button" class="btn btn-primario" @click="submitForgot">{{ t.sendReset }}</button>
        <button v-else-if="view === 'reset'" type="button" class="btn btn-primario" @click="submitReset">{{ t.resetTitle }}</button>
        <button v-else type="button" class="btn btn-primario" @click="submitAuth">
          {{ view === 'register' ? t.register : t.login }}
        </button>
        <div class="auth-links">
          <button v-if="view === 'login'" type="button" class="link" @click="view = 'forgot'">{{ t.forgot }}</button>
          <button v-if="view === 'login'" type="button" class="link" @click="view = 'register'">{{ t.register }}</button>
          <button v-if="view !== 'login'" type="button" class="link" @click="view = 'login'">{{ t.login }}</button>
          <button type="button" class="link" @click="view = 'landing'">{{ t.back }}</button>
        </div>
      </div>
    </main>

    <Panel
      v-else-if="company" :t="t" :locale="locale" :company="company"
      @company="company = $event"
    />
  </div>
</template>
