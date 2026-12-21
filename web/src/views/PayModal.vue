<script setup lang="ts">
import { ref } from "vue";
import type { Invoice } from "../api";
import { api, money, parseMoney } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import UiField from "../ui/UiField.vue";
import UiModal from "../ui/UiModal.vue";
import UiNumber from "../ui/UiNumber.vue";
import UiSegment from "../ui/UiSegment.vue";
import { useWorkspace } from "../wsContext";

const props = defineProps<{ invoice: Invoice }>();
const emit = defineEmits<{ close: [] }>();
const { t, locale } = useCtx();
const ws = useWorkspace();
const provider = ref("pix");
const amount = ref((props.invoice.balanceCents / 100).toFixed(2).replace(".", ","));
const installments = ref(1);
const error = ref("");
const fieldError = ref("");
const busy = ref(false);

const providers = [
  { value: "pix", label: "Pix" }, { value: "stripe", label: "Stripe" },
  { value: "mercadopago", label: "Mercado Pago" },
];

function setAmount(cents: number): void { amount.value = (cents / 100).toFixed(2).replace(".", ","); }

async function submit(): Promise<void> {
  error.value = ""; fieldError.value = "";
  const cents = parseMoney(amount.value);
  if (cents < 100 || cents > props.invoice.balanceCents) {
    fieldError.value = `${t.value.errAmount} ${money(props.invoice.balanceCents, locale.value)}.`;
    return;
  }
  busy.value = true;
  try {
    await api(`/api/invoices/${props.invoice.id}/pay`, {
      method: "POST",
      body: JSON.stringify({ provider: provider.value, amountCents: cents, installments: installments.value }),
    });
    await ws.refresh();
    ws.notify(t.value.chargeCreated);
    emit("close");
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
  busy.value = false;
}
</script>

<template>
  <UiModal :title="t.pay" @close="emit('close')">
    <form class="formulario" novalidate @submit.prevent="submit">
      <p v-if="error" class="aviso aviso-erro" role="alert">{{ error }}</p>
      <UiField :label="t.provider">
        <UiSegment v-model="provider" :options="providers" :label="t.provider" />
      </UiField>
      <UiField :label="t.amount" :error="fieldError" :hint="`${t.balance}: ${money(invoice.balanceCents, locale)}`" field-id="p-amount">
        <input id="p-amount" v-model="amount" type="text" inputmode="decimal" class="campo mono" data-autofocus autocomplete="off" />
        <div class="chips-raiz">
          <button type="button" class="chip-filtro" @click="setAmount(invoice.balanceCents)">{{ t.payAll }}</button>
          <button type="button" class="chip-filtro" @click="setAmount(Math.floor(invoice.balanceCents / 2))">{{ t.payHalf }}</button>
        </div>
      </UiField>
      <UiField :label="t.installments">
        <UiNumber v-model="installments" :min="1" :max="12" :label="t.installments" suffix="×" />
      </UiField>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" @click="emit('close')">{{ t.cancel }}</button>
        <button type="submit" class="btn btn-primario" :disabled="busy"><Icon name="credit-card" />{{ t.createCharge }}</button>
      </div>
    </form>
  </UiModal>
</template>
