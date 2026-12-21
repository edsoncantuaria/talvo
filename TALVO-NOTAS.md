# TALVO-NOTAS — renovação 36/42

Data: 21/12/2026. Branch `renovacao` → `main`. Autor dos commits: Edson Cantuaria A. Neto.

## 1. Diagnóstico (antes)

Fonte: prints do coordenador e leitura do código na entrada.

- Visual de "template": Archivo Narrow condensada na landing, Inter no painel, cartões repetidos; nada de identidade própria.
- Revisão de grupos em lista única, sem mestre-detalhe; sem regra reaplicável (mudar a regra exigia nova varredura).
- Controles nativos visíveis (select, checkbox, `title=`), sem tooltips próprios, sem toast.
- Landing sem protagonista (só texto e capturas soltas).
- Sidebar fixa sem recolher; mobile sem barra inferior.
- Servidor: `app.ts` com 538 linhas; sem exportação CSV/backup; sem cancelar cobrança; agendamento semanal sem escolher dia; cookie sem `Secure` em https.

## 2. Pesquisa

Sem Web Search interativa; leitura por `curl` das páginas públicas (só a home de cada fonte).

Categoria — buscadores de duplicados:

| Produto | Bom em | Padrão observado | O que levei |
| --- | --- | --- | --- |
| Czkawka / Krokiet | Velocidade, vários modos | Lista de resultados com seleção em massa e pré-visualização | Revisão antes de agir |
| dupeGuru | Pasta de referência | Pasta "de referência" nunca é marcada | Regra "da pasta preferida" |
| AllDup, Duplicate Cleaner | — | **Não consultados** (não buscados nesta rodada) | — |
| fdupes / jdupes / rmlint / fclones | Pipeline tamanho → amostra → hash; relatório | Simulação por padrão; hardlink não conta | Mesmo pipeline do motor; exportação CSV |

Referências novas de design (home de cada site):

| Fonte | Resultado |
| --- | --- |
| styles.refero.design | HTTP 200; consultado como repertório de estilos. |
| reactbits.dev | HTTP 200; descartado — kit de animação genérico (risco de slop). |
| scrolltide.co | HTTP 200; descartado — rolagem cinematográfica não serve a uma ferramenta de conferência. |
| landingfolio.com | HTTP 200; usado para comparar composição de hero com prova de produto. |
| navbar.gallery | HTTP 200; sidebar recolhível com tooltip. |
| cta.gallery | HTTP 200; um CTA primário com verbo + objeto. |
| 60fps.design | HTTP 200; só `transform`/`opacity`. |
| designspells.com | **Inacessível**: HTTP 429 (checkpoint Vercel). Sem leitura. |
| transitions.dev | Só a parte gratuita inspecionada; nada Pro usado. |

Parcial e honesto: a leitura foi só das páginas iniciais; nenhuma galeria foi percorrida em profundidade.

## 3. Referência nova e identidade

"Mesa de conferência de cópias": papel frio `#EEF0EC`, superfície `#FCFDFB`, tinta `#1C2420`, petróleo `#123B36` só na navegação, cobre `#B4552D` contido no CTA e na cópia mantida. IBM Plex Sans/Mono embutidas (OFL), peso máximo 600, raio ≤ 6px, sem sombra decorativa.

Fingerprint (6 dimensões) registrado em `projeto.json` antes da implementação (commit `8031a86`): layout mestre-detalhe; tipografia Plex; campo papel + trilho petróleo; forma raio ≤ 6; navegação sidebar recolhível + barra inferior no mobile; movimento = alternar a regra de cópia a manter recalcula a lista na hora. Comparado com os vizinhos em `_padrao/fingerprints.md`: diferença em ≥ 4 de 6 (detalhe em `docs/decisions.md`).

Landing: **um protagonista** — prova interativa da própria interface (grupo com 3 cópias, alternar "mais nova/mais antiga", restaurar). Sem foto, sem ilustração inventada. Os dados da prova levam o rótulo "Exemplo". `prefers-reduced-motion` respeitado; FAQ em disclosure próprio (sem `<details>`).

## 4. Nome

`agy -p` com `talvo-nome-prompt.txt`, tentado **uma vez** às 17:14 de 21/12/2026. Resposta exata:

```
error: Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 2h58m30s.
AGY_ERROR: {"short_error":"RESOURCE_EXHAUSTED (code 429) ... Resets in 2h58m30s.","status":"RESOURCE_EXHAUSTED","error_code":429,"retryable":true}
```

Decisão: **mantido Talvo**. Nenhum nome inventado; sem renomear produto nem repositório. Candidato DUVRA continua pendente de aprovação do agy; se aprovado depois, renomear produto + `gh repo rename duvra`, limpar resíduos visíveis e manter identificadores internos (env `TALVO_*`, banco, cookie). Domínio não registrado; INPI **não verificado**.

## 5. Fechamento sistêmico — evidência

Cada item tem teste (`test/fluxo.test.ts`, `test/groupModel.test.ts`, `test/icons.test.ts`, `e2e/talvo.spec.ts`):

- Jornada completa com dado criado: registrar → onboarding → autorizar pasta → varrer → revisar → quarentena → restaurar → economia.
- Exportação: CSV de grupos e do relatório (fórmulas neutralizadas com `'`) e backup JSON da conta sem hashes, sessões, tokens ou dados de Pix.
- Agendar / reagendar / cancelar (diária e semanal com dia da semana; migração `schedule_day`).
- Regra mudada (mais nova / mais antiga / pasta preferida) reaplicada na última varredura sem novo scan.
- Quarentena e restauração com números do relatório conferidos; restauração não sobrescreve.
- Cobrança: criar, pagar parcial/total, cancelar pendente (paga → 409, preservada), webhook idempotente.
- Isolamento entre empresas (403/404), 401 sem sessão, logout e novo login.
- Mobile 390: alvos ≥ 40–44px, sem overflow horizontal.
- Acessibilidade: axe sem violações sérias nas seis telas + trilho recolhido/tooltip.
- Zero `title=`, `alert/confirm/prompt`, `<select>`, checkbox/radio nativos visíveis no DOM (teste e2e).
- Idiomas pt/en/es com seletor só de bandeira (SVG), sem primeira pessoa (grep em locales e servidor limpo).

Refatoração sem mudar comportamento: `server/app.ts` 538 → 369 linhas (`report-routes.ts`, `billing-routes.ts`, `context.ts`).

## 6. Escopo de QA (comandos rodados após a última mudança de código)

| Comando | Resultado |
| --- | --- |
| `npm run check` (make check do motor, tsc, vue-tsc, eslint) | passou |
| `npm test` (fixtures C + vitest) | 4 arquivos / 18 testes, passou |
| `npm run build` | passou |
| `npx playwright test` | 6/6, passou |
| `node scripts/screenshots.mjs` | 28 capturas em `capturas-depois/` (ignorada pelo git); landing, revisão (1440/390), pastas, modal, quarentena, economia, plano, onboarding, trilho recolhido, login e vista resolvida conferidas visualmente; `onboarding-390`, `quarentena-1440` e `landing-prova` revisadas no fim. `empresa` conferida só de relance. |

Nota de ambiente: no meio da rodada o Chromium do Playwright (`chromium_headless_shell-1259`) sumiu do cache compartilhado; reinstalado com `npx playwright install chromium` (download gratuito).

Grep anti-ferramenta no diff de cada commit: limpo. Falso positivo conhecido: `cursor` em CSS (propriedade), não é menção a ferramenta.

## 7. Pendências e ressalvas

- Sem deploy; sem registro de domínio; INPI não verificado.
- Stitch **não** foi usado nesta rodada; a direção visual veio da identidade registrada e das capturas conferidas.
- CI não é gate: cota do GitHub Actions esgotada até 01/01/2027; verificação foi local. Workflow `ci.yml` existente não foi rodado.
- Pagamentos (Pix/Stripe/Mercado Pago) validados por teste com assinatura simulada; cobrança real só com chaves reais.
- A issue de referência de clean code não veio nomeada no prompt; usadas as referências da categoria e Hono (tabela em `docs/decisions.md`).
- Issues de ecossistema não criadas.
- Bandeira ES (flag-icons) pesa ~81 kB; aceito.
- AllDup e Duplicate Cleaner não pesquisados; designspells.com inacessível (429).
- Nome: aguardando agy (quota reseta em ~3h).

## 8. Correção da landing pós-revisão (21/12/2026, branch `correcao-landing`)

- Passos numerados 01/02/03 trocados por ícones do pacote lucide já embutido (pasta, agenda, arquivo), em lista sem ordinal.
- Headline alinhada à prova de 3 cópias: "guardado três vezes" / "stored three times" / "guardado tres veces".
- A prova mostra o recuperável do grupo (9,2 MB recuperáveis) antes da ação e só passa a "recuperados" depois de mover.
- Verificação local após a mudança: `npm run check` passou; `npm test` 18/18; `npm run build` passou; `npx playwright test` 6/6; capturas regeneradas (`capturas-depois/`, `docs/assets/`, `web/public/og.png`); `landing-inicial-1440` e `landing-fim-1440` conferidas. Sem deploy.
