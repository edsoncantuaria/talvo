<script setup lang="ts">
import { ref } from "vue";
import type { Messages } from "../i18n";
import { bytes, money } from "../api";

defineProps<{ t: Messages; locale: string }>();
const emit = defineEmits<{ start: []; login: [] }>();

const sample = [
  { hash: "9f2c41aa…e07b", size: 48_200_000, copies: 5, wasted: 192_800_000, paths: ["/srv/empresa/contratos/contrato-2026.pdf", "/srv/empresa/backup/contrato-2026 (1).pdf"] },
  { hash: "b7710d3e…19ac", size: 12_640_000, copies: 4, wasted: 37_920_000, paths: ["/srv/empresa/fotos/fachada.jpg", "/srv/empresa/site/fachada-final.jpg"] },
  { hash: "41d9f802…c5e1", size: 3_180_000, copies: 3, wasted: 6_360_000, paths: ["/srv/empresa/fiscal/notas-2025.zip", "/srv/empresa/arquivo/notas-2025.zip"] },
];
const totalWasted = sample.reduce((a, r) => a + r.wasted, 0);
const collapsed = ref(false);
</script>

<template>
  <main class="landing">
    <section class="hero">
      <p class="hero-marca">Talvo</p>
      <h1>{{ t.heroTitle }}</h1>
      <p class="hero-corpo">{{ t.heroBody }}</p>
      <div class="hero-acoes">
        <button type="button" class="btn btn-claro" @click="emit('start')">{{ t.start }}</button>
        <button type="button" class="btn btn-fantasma-claro" @click="emit('login')">{{ t.haveAccount }}</button>
      </div>
      <div class="ecos" :class="{ colapsado: collapsed }">
        <p class="ecos-rotulo mono">{{ t.demoLabel }} · SHA-256 {{ sample[0].hash }}</p>
        <div class="ecos-pilha" aria-hidden="true">
          <span v-for="n in 5" :key="n" class="eco mono" :style="{ '--i': n - 1 }">
            contrato-2026.pdf · {{ bytes(sample[0].size, locale) }}
          </span>
        </div>
        <div class="regua" aria-hidden="true">
          <span
            v-for="row in sample"
            :key="row.hash"
            class="regua-seg"
            :style="{ flexGrow: row.wasted }"
          />
        </div>
        <div class="ecos-pe">
          <p class="ecos-total">
            <strong>{{ bytes(totalWasted, locale) }}</strong> {{ t.wastedTotal }} ·
            {{ t.keptCopy }}: <span class="mono">{{ sample[0].paths[0] }}</span>
          </p>
          <button
            type="button"
            class="btn btn-fantasma-claro"
            :aria-pressed="collapsed"
            @click="collapsed = !collapsed"
          >
            {{ collapsed ? t.restoreAction : t.quarantineAction }}
          </button>
        </div>
      </div>
      <div class="hero-tabela" role="img" :aria-label="t.groups">
        <table>
          <thead>
            <tr><th>{{ t.hash }}</th><th class="num">{{ t.size }}</th><th class="num">{{ t.copies }}</th><th class="num">{{ t.wasted }}</th><th>{{ t.files }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in sample" :key="row.hash">
              <td class="mono">{{ row.hash }}</td>
              <td class="num">{{ bytes(row.size, locale) }}</td>
              <td class="num">{{ row.copies }}</td>
              <td class="num forte">{{ bytes(row.wasted, locale) }}</td>
              <td class="mono caminho">{{ row.paths[0] }}<br />{{ row.paths[1] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="secao">
      <h2>{{ t.howTitle }}</h2>
      <div class="passos">
        <article><span class="passo-num">1</span><h3>{{ t.how1t }}</h3><p>{{ t.how1 }}</p></article>
        <article><span class="passo-num">2</span><h3>{{ t.how2t }}</h3><p>{{ t.how2 }}</p></article>
        <article><span class="passo-num">3</span><h3>{{ t.how3t }}</h3><p>{{ t.how3 }}</p></article>
      </div>
    </section>

    <section class="secao motor">
      <h2>{{ t.engineTitle }}</h2>
      <p>{{ t.engineBody }}</p>
      <pre class="terminal">$ dupfind --json /srv/empresa
{"scanned":18432,"groups":[{"size":48200000,"sha256":"9f2c41aa…","copies":5,"wastedBytes":192800000}],"totals":{"groups":214,"wastedBytes":237080000}}
$ dupfind --quarantine /srv/quarentena /srv/empresa   # simulação: nada se move</pre>
    </section>

    <section class="secao preco">
      <div>
        <h2>{{ t.priceTitle }}</h2>
        <p>{{ t.priceBody }}</p>
        <p class="nota">{{ t.priceNote }}</p>
      </div>
      <p class="preco-valor">{{ money(14900, locale) }}<span>{{ t.perMonth }}</span></p>
      <button type="button" class="btn btn-primario" @click="emit('start')">{{ t.start }}</button>
    </section>

    <footer class="rodape">
      <span>Talvo · dupfind</span>
      <span>{{ t.tagline }}</span>
    </footer>
  </main>
</template>
