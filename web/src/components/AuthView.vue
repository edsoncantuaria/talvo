<script setup lang="ts">
import { ref, watch } from "vue";
import type { Company, UserInfo } from "../api";
import { api } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import LanguagePicker from "../ui/LanguagePicker.vue";
import UiField from "../ui/UiField.vue";

type Mode = "login" | "register" | "forgot" | "reset";
const props = defineProps<{ mode: Mode; resetToken: string; lang: string }>();
const emit = defineEmits<{
  mode: [mode: Mode]; back: []; lang: [value: string];
  done: [user: UserInfo, company: Company]; reset: [];
}>();
const { t } = useCtx();
const form = ref({ name: "", email: "", password: "", companyName: "" });
const errors = ref<Record<string, string>>({});
const error = ref("");
const notice = ref("");
const busy = ref(false);
const reveal = ref(false);
watch(() => props.mode, () => { errors.value = {}; error.value = ""; notice.value = ""; });

const titles = (): string => ({
  login: t.value.login, register: t.value.register, forgot: t.value.forgot, reset: t.value.resetTitle,
})[props.mode];

function validate(): boolean {
  const e: Record<string, string> = {};
  const f = form.value;
  if (props.mode === "register" && f.name.trim().length < 2) e.name = t.value.errName;
  if (props.mode === "register" && f.companyName.trim().length < 2) e.companyName = t.value.errCompanyName;
  if (props.mode !== "reset" && !/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = t.value.errEmail;
  if (props.mode !== "forgot" && props.mode !== "login" && f.password.length < 8) e.password = t.value.errPassword;
  if (props.mode === "login" && !f.password) e.password = t.value.errPassword;
  errors.value = e;
  return Object.keys(e).length === 0;
}

async function submit(): Promise<void> {
  error.value = ""; notice.value = "";
  if (!validate()) return;
  busy.value = true;
  try {
    const f = form.value;
    if (props.mode === "forgot") {
      const data = await api<{ message: string }>("/api/auth/forgot", { method: "POST", body: JSON.stringify({ email: f.email.trim() }) });
      notice.value = data.message;
    } else if (props.mode === "reset") {
      await api("/api/auth/reset", { method: "POST", body: JSON.stringify({ token: props.resetToken, password: f.password }) });
      emit("reset");
    } else {
      const path = props.mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const data = await api<{ user: UserInfo; company: Company }>(path, {
        method: "POST", body: JSON.stringify({ ...f, email: f.email.trim(), name: f.name.trim(), companyName: f.companyName.trim() }),
      });
      emit("done", data.user, data.company);
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
  busy.value = false;
}
</script>

<template>
  <div class="auth-pagina">
    <header class="auth-topo">
      <button type="button" class="marca-landing marca-clara" :aria-label="`Talvo — ${t.back}`" @click="emit('back')">
        <span class="marca-selo"><Icon name="files" /></span><strong>Talvo</strong>
      </button>
      <span class="espaco" />
      <LanguagePicker :value="lang" @change="emit('lang', $event)" />
    </header>
    <main class="auth">
      <aside class="auth-lateral">
        <h2>{{ t.authSideTitle }}</h2>
        <ul>
          <li><Icon name="shield-check" /><span>{{ t.authSide1 }}</span></li>
          <li><Icon name="archive-restore" /><span>{{ t.authSide2 }}</span></li>
          <li><Icon name="lock" /><span>{{ t.authSide3 }}</span></li>
        </ul>
      </aside>
      <form class="ficha auth-form" novalidate @submit.prevent="submit">
        <h1>{{ titles() }}</h1>
        <p v-if="error" class="aviso aviso-erro" role="alert">{{ error }}</p>
        <p v-if="notice" class="aviso aviso-ok" role="status">{{ notice }}</p>
        <UiField v-if="mode === 'register'" :label="t.name" :error="errors.name" field-id="a-name">
          <input id="a-name" v-model="form.name" type="text" class="campo" autocomplete="name" />
        </UiField>
        <UiField v-if="mode === 'register'" :label="t.companyName" :error="errors.companyName" field-id="a-company">
          <input id="a-company" v-model="form.companyName" type="text" class="campo" autocomplete="organization" />
        </UiField>
        <UiField v-if="mode !== 'reset'" :label="t.email" :error="errors.email" field-id="a-email">
          <input id="a-email" v-model="form.email" type="email" class="campo" autocomplete="email" />
        </UiField>
        <UiField
          v-if="mode !== 'forgot'" :label="mode === 'reset' ? t.newPassword : t.password"
          :error="errors.password" :hint="mode === 'login' ? '' : t.passwordHint" field-id="a-pass"
        >
          <span class="campo-senha">
            <input
              id="a-pass" v-model="form.password" :type="reveal ? 'text' : 'password'" class="campo"
              :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            />
            <button
              type="button" class="btn-olho" :aria-label="reveal ? t.hidePassword : t.showPassword"
              :aria-pressed="reveal" @click="reveal = !reveal"
            >
              <Icon :name="reveal ? 'eye-off' : 'eye'" />
            </button>
          </span>
        </UiField>
        <button type="submit" class="btn btn-primario btn-bloco" :disabled="busy">
          {{ mode === "forgot" ? t.sendReset : mode === "reset" ? t.resetTitle : mode === "register" ? t.createAccount : t.login }}
        </button>
        <div class="auth-links">
          <button v-if="mode === 'login'" type="button" class="link" @click="emit('mode', 'forgot')">{{ t.forgot }}</button>
          <button v-if="mode === 'login'" type="button" class="link" @click="emit('mode', 'register')">{{ t.noAccount }}</button>
          <button v-if="mode !== 'login'" type="button" class="link" @click="emit('mode', 'login')">{{ t.haveAccount }}</button>
        </div>
      </form>
    </main>
  </div>
</template>
