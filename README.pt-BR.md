# Talvo

Identidade visual: campo aço-azul profundo, o arquivo repetido em ecos que colapsam na quarentena e a régua de economia proporcional como espinha da página; display condensada Archivo Narrow, corpo Inter e hash em mono.

Arquivos duplicados da empresa encontrados e espaço recuperado sem apagar
nada. A Talvo são duas peças que trabalham juntas:

- **`dupfind`** — buscador de duplicados em C11. Agrupa por tamanho,
  compara uma amostra do início, meio e fim e confirma com SHA-256 completo,
  em paralelo. Hardlinks do mesmo arquivo não contam como desperdício, links
  simbólicos não são seguidos sem pedido explícito e o padrão é simulação: nada se
  move sem `--apply` e nada é apagado, nunca.
- **O painel Talvo** — Vue 3 + Hono + `node:sqlite`. Autoriza pastas do
  servidor, varre na hora ou com agendamento diário/semanal, revisa os
  grupos duplicados numa tabela, mantém a cópia escolhida (mais nova,
  mais antiga ou pasta preferida) e move o resto para a quarentena reversível
  depois da confirmação no modal. Relatório de economia e histórico inclusos.

![Landing da Talvo](docs/assets/landing-1440.png)
![Grupos duplicados](docs/assets/grupos-1440.png)
![Grupos duplicados no celular](docs/assets/grupos-390.png)

## O motor

```sh
make                      # compila ./dupfind (cc, gcc ou clang)
./dupfind /srv/empresa
./dupfind --json /srv/empresa
./dupfind --min-size 1M --exclude '*.tmp' --threads 8 /srv/empresa
./dupfind --quarantine /srv/quarentena /srv/empresa        # simulação
./dupfind --quarantine /srv/quarentena --apply /srv/empresa
make check                # vetores SHA-256 + testes de fixture em t/
make install PREFIX=/usr/local
```

Opções: `--json`, `-0`, `--min-size N` (sufixos K/M/G), `--exclude GLOB`
(repetível), `--threads N`, `--follow-symlinks`, `--include-empty`,
`--lang en|pt|es` (ou `LANG`). Saída estável: `0` varredura completa, `2`
uso inválido, `3` erros parciais. A quarentena mantém a cópia mais nova,
move as outras para `DIR/<prefixo-sha256>/` sem sobrescrever e registra cada
movimento em `manifest.tsv`.

## O painel

```sh
npm ci
npm run build
TALVO_ALLOWED_ROOTS=/srv/empresa:/srv/arquivo npm start
```

Abrir http://localhost:4173, criar conta e autorizar uma pasta dentro das
raízes liberadas — fora delas, a Talvo recusa. A configuração fica em
variáveis de ambiente; veja `.env.example` (SMTP para recuperação de senha,
Pix/Stripe/Mercado Pago para o plano Empresa em 1–12× com pagamento parcial
e webhooks assinados).

## Testes

```sh
npm run check
npm test
npm run test:e2e
npm run screenshots
```

Licença MIT. Interface e CLI em português, inglês e espanhol.
