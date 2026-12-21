<script setup lang="ts">
import { computed, ref } from "vue";
import type { Invoice, Payment } from "../api";
import { money } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import UiModal from "../ui/UiModal.vue";
import PayModal from "./PayModal.vue";
import { useWorkspace } from "../wsContext";

const { t, locale } = useCtx();
const ws = useWorkspace();
const paying = ref<Invoice | null>(null);
const cancelling = ref<Payment | null>(null);
const hasOpen = computed(() => ws.invoices.value.some((i) => i.balanceCents > 0));

function statusLabel(status: string): string {
  return status === "pago" ? t.value.paid : status === "cancelado" ? t.value.cancelled : t.value.pending;
}
function statusClass(status: string): string {
  return status === "pago" ? "selo-ok" : status === "cancelado" ? "" : "selo-quarantine";
}
function copy(code: string): void {
  void navigator.clipboard?.writeText(code).then(() => ws.notify(t.value.copied));
}
async function confirmCancel(): Promise<void> {
  if (cancelling.value) await ws.cancelPayment(cancelling.value.id);
  cancelling.value = null;
}
</script>

<template>
  <section>
    <header class="conteudo-cabecalho">
      <h1>{{ t.billing }}</h1>
      <span class="espaco" />
      <button v-if="!hasOpen" type="button" class="btn btn-primario" @click="ws.createInvoice()">
        <Icon name="receipt" />{{ t.newInvoice }}
      </button>
    </header>
    <p class="meta">{{ t.priceBody }} <span class="mono">{{ money(14900, locale) }}</span>{{ t.perMonth }}. {{ t.priceNote }}</p>
    <div v-if="ws.invoices.value.length === 0" class="vazio">
      <p>{{ t.emptyInvoices }}</p>
    </div>
    <article v-for="invoice in ws.invoices.value" :key="invoice.id" class="ficha fatura">
      <div class="fatura-topo">
        <div>
          <h2>{{ invoice.code }}</h2>
          <p class="meta">{{ invoice.description }}</p>
        </div>
        <button
          v-if="invoice.balanceCents > 0" type="button" class="btn btn-primario"
          @click="paying = invoice"
        >
          <Icon name="credit-card" />{{ t.pay }}
        </button>
        <span v-else class="selo selo-ok"><Icon name="circle-check" />{{ t.settled }}</span>
      </div>
      <div class="regua" role="img" :aria-label="`${money(invoice.paidCents, locale)} / ${money(invoice.totalCents, locale)}`">
        <span class="regua-seg livre regua-assenta" :style="{ width: `${(invoice.paidCents / invoice.totalCents) * 100}%` }" />
      </div>
      <dl class="resumo-lista resumo-fatura">
        <div><dt>{{ t.total }}</dt><dd class="mono">{{ money(invoice.totalCents, locale) }}</dd></div>
        <div><dt>{{ t.paid }}</dt><dd class="mono verde">{{ money(invoice.paidCents, locale) }}</dd></div>
        <div><dt>{{ t.balance }}</dt><dd class="mono forte">{{ money(invoice.balanceCents, locale) }}</dd></div>
      </dl>
      <ul v-if="invoice.payments.length" class="pagamentos">
        <li v-for="p in invoice.payments" :key="p.id">
          <span class="forte">{{ p.provider === "mercadopago" ? "Mercado Pago" : p.provider === "stripe" ? "Stripe" : "Pix" }}</span>
          <span class="mono">{{ money(p.amountCents, locale) }} · {{ p.installments }}×</span>
          <span class="selo" :class="statusClass(p.status)">{{ statusLabel(p.status) }}</span>
          <span class="espaco" />
          <a v-if="p.checkoutUrl && p.status === 'pendente'" :href="p.checkoutUrl" target="_blank" rel="noreferrer" class="link">
            {{ t.openCheckout }}
          </a>
          <button v-if="p.pixCode && p.status === 'pendente'" type="button" class="btn btn-vazado btn-pequeno" @click="copy(p.pixCode)">
            <Icon name="copy" />{{ t.pixCode }}
          </button>
          <button v-if="p.status === 'pendente'" type="button" class="btn btn-vazado btn-pequeno" @click="cancelling = p">
            <Icon name="ban" />{{ t.cancelCharge }}
          </button>
        </li>
      </ul>
    </article>

    <PayModal v-if="paying" :invoice="paying" @close="paying = null" />
    <UiModal v-if="cancelling" :title="t.cancelChargeTitle" alert @close="cancelling = null">
      <p>{{ t.cancelChargeBody }}</p>
      <p class="forte mono">{{ money(cancelling.amountCents, locale) }} · {{ cancelling.provider }}</p>
      <div class="modal-acoes">
        <button type="button" class="btn btn-vazado" data-autofocus @click="cancelling = null">{{ t.keepCharge }}</button>
        <button type="button" class="btn btn-perigoso" @click="confirmCancel">{{ t.cancelChargeYes }}</button>
      </div>
    </UiModal>
  </section>
</template>
