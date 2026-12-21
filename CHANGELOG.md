# Changelog

## Não publicada

- Renovação 36/42: identidade "mesa de conferência de cópias" (papel frio,
  trilho petróleo só na navegação, cobre contido em ação e cópia mantida,
  IBM Plex Sans e Mono embutidas) no lugar do campo aço-azul e da Archivo Narrow.
- Painel com revisão mestre-detalhe (grupos por espaço recuperável à
  esquerda, cópias e regra à direita), navegação lateral recolhível com
  tooltip próprio, barra inferior no celular e vazio guiado de primeira pasta.
- Controles próprios em todo o painel (select, hora, número, segmento,
  chave, menu, modal, toast, disclosure, arquivo); nenhum controle nativo,
  `title`, `alert`, `confirm` ou `details`.
- Landing nova: uma prova de interface interativa (regra de cópia mantida,
  quarentena e restauração) no lugar da pilha de cartões desenhada.
- Trocar a regra de cópia mantida reflete na revisão sem nova varredura.
- Agendamento semanal com dia da semana e hora escolhidos; remarcar e cancelar.
- Exportação em CSV (grupos e relatório) e backup JSON da conta sem segredos.
- Cancelar cobrança pendente preservando o valor já pago; cookie `Secure`
  atrás de HTTPS; raízes autorizadas visíveis no painel.
- Relatório de economia por última varredura de cada pasta, descontando o
  que já está na quarentena.
- Testes: jornada e2e com dado criado, axe nas seis telas, reduced-motion,
  isolamento entre empresas, exportações, cobrança e ícones.

## 1.0.0 — 2026-12-12

- Motor `dupfind` em C11: agrupamento por tamanho, amostra início/meio/fim,
  SHA-256 completo, threads, hardlinks como apelidos, symlinks opt-in,
  saída texto/`-0`/JSON, quarentena com simulação por padrão e manifesto.
- Painel Talvo (Vue 3 + Hono + node:sqlite): pastas autorizadas, varreduras
  manuais e agendadas, tabela de grupos, regra de manter
  (mais novo/mais antigo/pasta preferida), quarentena reversível com
  confirmação, relatório de economia e histórico.
- Conta completa com recuperação por SMTP, logo da empresa, cobrança do
  plano via Pix, Stripe e Mercado Pago em 1–12× com pagamento parcial e
  webhooks assinados. Interface e CLI em pt-BR, inglês e espanhol.
