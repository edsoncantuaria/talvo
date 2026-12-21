<script setup lang="ts">
import { money } from "../api";
import { useCtx } from "../context";
import Icon from "../ui/Icon.vue";
import LanguagePicker from "../ui/LanguagePicker.vue";
import UiDisclosure from "../ui/UiDisclosure.vue";
import ProofReview from "./ProofReview.vue";

defineProps<{ lang: string }>();
const emit = defineEmits<{ start: []; login: []; lang: [value: string] }>();
const { t, locale } = useCtx();
</script>

<template>
  <div class="landing">
    <header class="topo-landing sobre-petroleo">
      <span class="marca-landing"><span class="marca-selo"><Icon name="files" /></span><strong>Talvo</strong></span>
      <span class="espaco" />
      <LanguagePicker :value="lang" @change="emit('lang', $event)" />
      <button type="button" class="btn btn-contorno-claro btn-pequeno" @click="emit('login')">{{ t.login }}</button>
    </header>

    <main>
      <section class="hero">
        <div class="hero-texto">
          <h1>{{ t.heroTitle }}</h1>
          <p class="hero-corpo">{{ t.heroBody }}</p>
          <div class="hero-acoes">
            <button type="button" class="btn btn-primario" @click="emit('start')">
              <Icon name="folder-plus" />{{ t.start }}
            </button>
          </div>
          <p class="meta hero-nota">{{ t.heroNote }}</p>
        </div>
        <ProofReview />
      </section>

      <section class="secao">
        <h2>{{ t.howTitle }}</h2>
        <ol class="como-lista">
          <li><span class="como-n">01</span><div><h3>{{ t.how1t }}</h3><p>{{ t.how1 }}</p></div></li>
          <li><span class="como-n">02</span><div><h3>{{ t.how2t }}</h3><p>{{ t.how2 }}</p></div></li>
          <li><span class="como-n">03</span><div><h3>{{ t.how3t }}</h3><p>{{ t.how3 }}</p></div></li>
        </ol>
      </section>

      <section class="secao">
        <h2>{{ t.engineTitle }}</h2>
        <p class="secao-corpo">{{ t.engineBody }}</p>
        <pre class="terminal" :aria-label="t.engineSample"><b>$</b> dupfind --json /srv/empresa
{"scanned":18432,"groups":[{"size":4820000,"copies":3,"wastedBytes":9640000}], …}
<b>$</b> dupfind --quarantine /srv/quarentena /srv/empresa   <i># {{ t.engineDry }}</i></pre>
      </section>

      <section class="secao">
        <h2>{{ t.limitsTitle }}</h2>
        <ul class="limites">
          <li><Icon name="shield-check" /><span>{{ t.limit1 }}</span></li>
          <li><Icon name="folder-search" /><span>{{ t.limit2 }}</span></li>
          <li><Icon name="undo-2" /><span>{{ t.limit3 }}</span></li>
        </ul>
      </section>

      <section class="secao">
        <div class="preco-bloco">
          <div>
            <h2>{{ t.priceTitle }}</h2>
            <p>{{ t.priceBody }}</p>
            <p class="meta">{{ t.priceNote }}</p>
          </div>
          <p class="preco-valor mono">{{ money(14900, locale) }}<span>{{ t.perMonth }}</span></p>
          <button type="button" class="btn btn-vazado" @click="emit('start')">{{ t.createAccount }}</button>
        </div>
      </section>

      <section class="secao">
        <h2>{{ t.faqTitle }}</h2>
        <div class="faq-lista">
          <UiDisclosure :title="t.faq1q"><p>{{ t.faq1a }}</p></UiDisclosure>
          <UiDisclosure :title="t.faq2q"><p>{{ t.faq2a }}</p></UiDisclosure>
          <UiDisclosure :title="t.faq3q"><p>{{ t.faq3a }}</p></UiDisclosure>
          <UiDisclosure :title="t.faq4q"><p>{{ t.faq4a }}</p></UiDisclosure>
        </div>
      </section>
    </main>

    <footer class="rodape">
      <span>Talvo · dupfind</span>
      <span>{{ t.tagline }}</span>
    </footer>
  </div>
</template>
