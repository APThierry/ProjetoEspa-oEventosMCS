# CLAUDE.md — Sistema de Eventos Monte Carmo Shopping (MCS)

Sistema interno de gestão do espaço de eventos (calendário, reservas, parcelas, despesas, relatórios). Interface em PT-BR, fuso America/Sao_Paulo, moeda BRL.

## Stack
Next.js 14 (App Router) · React 18 · TypeScript · Tailwind + shadcn/ui · Supabase (Postgres, Auth, RLS) · Vercel (região gru1, cron). E-mail: Microsoft Graph (`lib/email.ts`).

## Comandos
- `npm run dev` · `npx tsc --noEmit` · `npm run build`
- Lint ainda não configurado; sem testes automatizados (ver `docs/PLANO_DE_IMPLEMENTACAO.md`).

## Convenções
- Constantes/labels centralizadas em `lib/constants.ts`; tipos em `lib/types.ts`. Não alterar identificadores (`CEV_502`, `FPP_501`, `PRE_RESERVA`, `PAGO`/`NAO_PAGO`, categorias).
- APIs sensíveis: usar `requireRole([...])` de `lib/auth/require-role.ts`. Esconder botão não é segurança.
- Dinheiro: nunca calcular a partir de texto formatado; `parseCurrency` para entrada BR.
- Datas só-dia: `YYYY-MM-DD` + `parseISO`, evitar `new Date('YYYY-MM-DD')`.
- Status de reserva, contrato e pagamento são independentes.

## Restrições de banco (obrigatório)
- Banco de produção contém dados reais. Nunca `DROP`, `TRUNCATE`, `DELETE` sem filtro, `supabase db reset` remoto.
- Migrations em `supabase/migrations/`, somente aditivas, aplicadas apenas com autorização explícita do responsável.
- Não enviar e-mails/WhatsApp reais em testes. Não fazer push/deploy sem autorização.

## Documentação
`docs/DIAGNOSTICO.md`, `docs/PLANO_DE_IMPLEMENTACAO.md`, `docs/PROGRESSO.md`, `docs/BANCO_DE_DADOS.md`. Atualize `docs/PROGRESSO.md` ao concluir itens.
