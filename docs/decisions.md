# Decisions

- **C11 + POSIX, no external crypto dependency.** SHA-256 is implemented in
  `src/sha256.c` and covered by known-answer tests, so the binary builds
  anywhere with `cc` and pthreads.
- **Three-stage grouping.** Size first (unique sizes are never opened), then
  a head/middle/tail sample, then full SHA-256 only for sample collisions.
- **Hardlinks are aliases, not waste.** Same device+inode collapses to one
  entry; the other paths are listed but never counted or moved.
- **Dry-run by default.** The CLI never deletes; `--quarantine` prints a plan
  and only `--apply` moves files, keeping the newest copy and writing
  `manifest.tsv`. The panel mirrors this with a confirmation modal and
  per-file restore.
- **Authorized roots.** The panel refuses folders outside
  `TALVO_ALLOWED_ROOTS`, resolving symlinks before checking, and invokes the
  binary with `execFile` and an argument array (no shell).
- **Panel stack.** Vue 3 + Hono + `node:sqlite`, one process, scheduled scans
  checked every minute in-process.

## Renovação 36/42

- **Identidade.** Papel frio de trabalho, trilho petróleo só na navegação e no
  selo do produto, cobre contido em ação, foco e cópia mantida; verde só em
  economia e pago, âmbar só em quarentena. IBM Plex Sans (interface) e Plex
  Mono (hash, caminhos, valores) embutidas, peso máximo 600, raio máximo 6px.
  A diferença para o Talvo anterior e para os vizinhos está no
  `projeto.json` (fingerprint, ≥4 de 6 por vizinho).
- **Revisão mestre-detalhe.** A lista de grupos (ordenada por espaço
  recuperável) fica à esquerda e o detalhe do grupo à direita; no celular o
  detalhe vira folha inferior. Selecionar para quarentena é opt-in (nenhum
  grupo marcado por padrão): revisão antes de agir.
- **Regra de cópia mantida reaplicada sem varredura.** `reapplyRule` recalcula
  `keep` na última varredura da pasta, pulando grupos já (parcialmente)
  quarentenados. Alternativa descartada: exigir nova varredura, que faria a
  tela mentir até a próxima execução.
- **Relatório.** O desperdício atual é a soma, por pasta, das cópias
  excedentes ainda no lugar da última varredura concluída; o que está na
  quarentena sai dessa conta e aparece à parte.
- **Cancelar cobrança.** Só cobrança pendente cancela, localmente. Pago é
  imutável. Se o provedor confirmar depois de um cancelamento local, o webhook
  ainda registra o pagamento (dinheiro recebido não se descarta).
- **Exportações.** CSV neutraliza fórmulas (`=`, `+`, `-`, `@`); o backup JSON
  não inclui hash de senha, sessão, token, código Pix nem id de provedor.
- **Controles próprios.** Nenhum `select`, `details`, `title`, `alert`,
  `confirm` ou checkbox/radio nativo visível; o e2e falha se algum aparecer.
- **Rotas.** `app.ts` ficou com autenticação, empresa, pastas, varreduras e
  quarentena; cobrança e relatório/exportação foram para módulos próprios
  sem mudar comportamento.

| Referência | O que espelhei | Onde | Divergência |
| --- | --- | --- | --- |
| fclones | Agrupar por tamanho, depois amostra, depois hash completo; relatório exportável | `src/`, exportação CSV | Painel web com quarentena em vez de ações destrutivas |
| jdupes | Hardlink como apelido, não desperdício; simulação por padrão | `src/`, README | — |
| Czkawka / dupeGuru | Revisão antes de agir, regra de cópia a manter, pasta de referência | revisão mestre-detalhe, regra "da pasta preferida" | Sem similaridade de imagem/áudio (fora do escopo) |
| rmlint | Resultado como lista de ações revisável | quarentena com manifesto | Nunca remove |
| Hono (rotas modulares) | Um módulo por área registrando rotas num contexto comum | `server/*-routes.ts`, `server/context.ts` | Contexto próprio em vez de middleware de sessão |

A issue de clean code desta renovação não veio nomeada no prompt; as
referências acima são as da categoria (buscadores de duplicados) e do
framework HTTP em uso.
