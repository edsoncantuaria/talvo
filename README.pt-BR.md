# Talvo

Arquivos duplicados da empresa encontrados e espaço recuperado sem apagar
nada. Duas peças trabalham juntas:

- **`dupfind`**: buscador de duplicados em C11. Agrupa por tamanho, compara
  uma amostra do início, do meio e do fim e confirma com SHA-256 completo, em
  paralelo. Hardlinks do mesmo arquivo não contam como desperdício, links
  simbólicos não são seguidos sem pedido explícito e o padrão é simulação:
  nada se move sem `--apply` e nada é apagado, nunca.
- **O painel**: Vue 3 + Hono + `node:sqlite`. Autoriza pastas dentro de raízes
  liberadas no servidor, varre na hora ou com agendamento diário/semanal, lista
  os grupos duplicados numa revisão mestre-detalhe, aplica a regra de cópia
  mantida (mais nova, mais antiga ou pasta preferida) e move as cópias
  excedentes para uma quarentena reversível depois da confirmação em modal.
  Relatório de economia, histórico, exportação em CSV e JSON e plano da
  empresa pago por Pix, Stripe ou Mercado Pago.

![Landing](docs/assets/landing-1440.png)
![Revisão](docs/assets/grupos-1440.png)

## O que faz

| Área | Comportamento |
| --- | --- |
| Pastas | Só caminhos cujo caminho real fica dentro de `TALVO_ALLOWED_ROOTS`. O resto é recusado com o motivo. |
| Varredura | Na hora ou agendada (diária, ou semanal em um dia escolhido) em horário escolhido. Remarcar e cancelar a qualquer momento. |
| Revisão | Grupos ordenados por espaço recuperável. Busca e filtros de extensão, tamanho e estado. Trocar a regra de cópia mantida atualiza a revisão sem nova varredura. |
| Quarentena | Cópias excedentes vão para uma pasta separada depois da confirmação em modal. Cada movimento é registrado e restaurável no caminho original. |
| Economia | Recuperável, na quarentena, encontrado e histórico. Lista de grupos e relatório exportam em CSV. |
| Conta | Nome e logo da empresa, recuperação de senha por SMTP, backup da conta em JSON sem senhas, sessões nem chaves de pagamento. |
| Plano | Pix copia e cola, Stripe Checkout e preferência do Mercado Pago, 1 a 12 parcelas, pagamento parcial, webhooks assinados e idempotentes, cancelamento de cobrança pendente sem tocar no que já foi pago. |
| Idiomas | Português (Brasil), inglês e espanhol, escolhidos por bandeira. |

## Limites

- Nada é apagado. A quarentena é a única ação.
- A restauração falha, sem sobrescrever, quando outro arquivo ocupou o caminho original.
- A quarentena usa `rename` e cai para copiar + remover entre sistemas de arquivos; manter no mesmo volume das raízes deixa a movimentação instantânea.
- Pix, Stripe e Mercado Pago só funcionam com credenciais reais no ambiente. Sem elas a cobrança falha com mensagem visível, sem aprovação fingida.
- Cobrança cancelada localmente não é cancelada no provedor. Se o provedor confirmar depois, o webhook ainda registra o pagamento: dinheiro recebido nunca é descartado.
- Registro de marca (INPI) e de domínio do nome não foram verificados aqui.

## Telas

| | |
| --- | --- |
| ![Pastas](docs/assets/pastas-1440.png) | ![Quarentena](docs/assets/quarentena-1440.png) |
| ![Economia](docs/assets/economia-1440.png) | ![Plano](docs/assets/plano-1440.png) |
| ![Vazio guiado](docs/assets/onboarding-1440.png) | ![Navegação recolhida](docs/assets/sistema-recolhido-1440.png) |
| ![Revisão no celular](docs/assets/grupos-390.png) | ![Landing no celular](docs/assets/landing-inicial-390.png) |

## Rodar

```sh
npm ci
npm run build                 # motor + web + servidor
TALVO_ALLOWED_ROOTS=/srv/empresa:/srv/arquivo npm start
```

Abra http://localhost:4173, crie a conta, autorize uma pasta dentro de uma
raiz liberada e varra. O motor também roda sozinho:

```sh
make                          # compila ./dupfind (cc, gcc ou clang)
./dupfind --json /srv/empresa
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/empresa
./dupfind --quarantine /srv/quarentena /srv/empresa           # simulação
./dupfind --quarantine /srv/quarentena --apply /srv/empresa   # move e grava manifest.tsv
```

Opções: `--json`, `-0`, `--min-size N` (K/M/G), `--exclude GLOB` (repetível),
`--threads N`, `--follow-symlinks` (com proteção contra ciclos),
`--include-empty`, `--lang en|pt|es`. Códigos de saída: `0` completo, `2` uso,
`3` erros parciais.

Dados de demonstração (arquivos duplicados reais e uma conta, nunca parte da
instalação padrão):

```sh
mkdir -p /tmp/talvo-demo
TALVO_ALLOWED_ROOTS=/tmp/talvo-demo npm start &
node scripts/seed-demo.mjs http://127.0.0.1:4173 /tmp/talvo-demo
```

## Ambiente

Veja `.env.example`. Necessárias para uma instalação útil: `TALVO_ALLOWED_ROOTS`,
`TALVO_QUARANTINE_DIR`, `TALVO_DB`, `APP_URL`. Opcionais: `SMTP_*`
(recuperação de senha), `PIX_KEY`/`PIX_CITY`, `STRIPE_SECRET_KEY`/
`STRIPE_WEBHOOK_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`/`MERCADOPAGO_WEBHOOK_SECRET`.
Segredos nunca saem pela API, nem em log, nem em exportação.

## Produção

- Rodar `node dist/main.js` atrás de proxy reverso com TLS. Com `APP_URL=https://…`
  ou `X-Forwarded-Proto: https`, o cookie de sessão sai `Secure`.
- Manter `data/` (SQLite, WAL) e a pasta de quarentena em armazenamento
  persistente e com backup; o backup JSON do painel cobre configuração e
  histórico, não o conteúdo dos arquivos.
- Apontar os webhooks dos provedores para `/api/webhooks/stripe` e
  `/api/webhooks/mercadopago`.
- As varreduras agendadas rodam no próprio processo, conferidas a cada minuto.

## Validação

```sh
npm run check       # motor + typecheck + lint
npm test            # fixtures em C + Vitest (motor, API, isolamento, exportação, cobrança, ícones)
npm run test:e2e    # Playwright: jornada completa com dado criado, axe, celular, reduced-motion
npm run screenshots # capturas-depois/ e docs/assets/
```

A jornada e2e cobre: cadastro, primeira pasta guiada (recusa fora da raiz
mantém o digitado), varredura real pelo motor C, troca da regra de cópia
mantida, quarentena com modal, restauração, nova varredura, agendar/remarcar/
cancelar, logo da empresa, downloads de CSV e backup, Pix parcial e
cancelamento da cobrança, sair e entrar de novo, isolamento entre empresas e
401 anônimo.

## Estrutura

`src/` motor em C · `t/`, `tests/` testes do motor · `server/` API Hono ·
`web/` painel Vue · `test/` Vitest · `e2e/` Playwright · `docs/decisions.md`
decisões.

## Créditos

IBM Plex Sans e Mono (SIL OFL 1.1), ícones Lucide (ISC) e flag-icons (MIT)
embutidos localmente; as licenças ficam ao lado dos arquivos em
`web/src/assets/`. Não há fotografias. Licença MIT no código. Interface e CLI
em English, Português (pt-BR) e Español.
