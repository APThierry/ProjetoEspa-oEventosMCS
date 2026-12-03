# Sistema de Gerenciamento do Espaço de Eventos — Monte Carmo Shopping

Sistema web interno para gerenciar o calendário de eventos do Monte Carmo Shopping (Betim/MG): reservas, contratos, parcelas, pagamentos, despesas, relatórios e alertas.

## Funcionalidades
- Calendário anual, mensal e diário com feriados
- Eventos (tipos CEV – 502 e FPP – 501; categorias Stand Up, Teatral, Musical, Formatura, Empresarial, Feiras, Congresso, Outros)
- Status de reserva: Pré-Reserva, Reserva em Andamento, Reserva Confirmada
- Parcelas contratuais (Pago / Não Pago; vencido é calculado)
- Despesas (Comissão, Mão de Obra, Manutenção) com importação de Excel
- Relatórios e dashboard
- Usuários com perfis ADMIN, EDITOR e VISUALIZADOR

## Tecnologias
Next.js 14, React 18, TypeScript, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL + Auth + RLS), Vercel, Microsoft Graph (e-mail).

## Estrutura
```
app/(auth)        login
app/(dashboard)   páginas internas (calendario, eventos, despesas, relatorios, usuarios, configuracoes)
app/api           cron, e-mail, importação de despesas, usuários, webhook WhatsApp
components/       calendar, events, layout, shared, ui
hooks/ lib/ services/
supabase/migrations/
docs/             diagnóstico, plano, progresso, banco de dados
```

## Instalação e execução local
```bash
npm ci
cp .env.example .env.local   # preencha os valores
npm run dev                  # http://localhost:3000
```
Verificações: `npm test`, `npx tsc --noEmit` e `npm run build`.

## Variáveis de ambiente
Ver `.env.example`. Obrigatórias: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`. E-mail: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `EMAIL_FROM`. WhatsApp é opcional.

## Supabase
- Desabilite o cadastro público (Auth → Providers → Email). Usuários são criados por ADMIN em `/usuarios`.
- Configure as URLs de redirecionamento do Auth com o domínio da Vercel.
- Schema e RLS: ver `docs/BANCO_DE_DADOS.md`. **Nunca rode reset no banco remoto.**

## Vercel
- Região `gru1`; cron diário `0 11 * * *` (08:00 de Brasília) em `/api/cron/check-alerts`, autenticado por `CRON_SECRET`.
- Cadastre as variáveis em Preview e Production. Teste em Preview antes de promover para produção.

## Alertas por e-mail
- O cron diário envia **um e-mail por destinatário** com as parcelas não pagas vencidas e as que vencem nos próximos 10 dias.
- Destinatários: ADMIN e EDITOR com "receber alertas" ativo e e-mail de notificação preenchido.
- Sem repetição: parcela a vencer é avisada uma vez; vencida é lembrada a cada 7 dias (controle por `alert_logs`).
- **Envio real só com `ALERTS_ENABLED=true`.** Sem isso a rota roda em simulação e só retorna os totais.
- Teste manual: `curl -H "Authorization: Bearer $CRON_SECRET" https://SEU-DOMINIO/api/cron/check-alerts`

## Perfis de acesso
| | ADMIN | EDITOR | VISUALIZADOR |
|---|---|---|---|
| Consultar calendário/eventos | ✔ | ✔ | ✔ |
| Criar/editar eventos, parcelas, despesas | ✔ | ✔ | — |
| Usuários, configurações, envio de e-mail | ✔ | — | — |

## Backup e recuperação
- Antes de qualquer migration: backup pelo painel Supabase (Database → Backups) ou `pg_dump`.
- Restauração: pelo painel (point-in-time, conforme plano) ou `psql` a partir do dump em um projeto de teste antes de produção.

## Solução de problemas
- Redirecionado sempre ao login: verifique as variáveis do Supabase e URLs de Auth.
- Cron retorna 401: `CRON_SECRET` ausente ou diferente.
- E-mail falha: verifique `AZURE_*` e permissão `Mail.Send` no app do Azure.

## Manutenção
Consulte `CLAUDE.md` e `docs/PROGRESSO.md`.
