# Plano de Implementação

Princípio: evolução gradual, sem alterar dados existentes. Toda mudança de banco vira migration revisada e só é aplicada com autorização.

## Etapa 1 — Diagnóstico ✅
Ver `docs/DIAGNOSTICO.md`.

## Etapa 2 — Segurança (P0)
- [x] Verificação de perfil no servidor (`lib/auth/require-role.ts`) nas APIs de e-mail e importação
- [x] Cron fechado sem `CRON_SECRET`; sem dados financeiros na resposta
- [x] Webhook WhatsApp desabilitado sem configuração; sem log de conteúdo
- [ ] **Exportar schema/RLS reais** (consultas em `docs/BANCO_DE_DADOS.md`) — depende do responsável
- [ ] Migration de RLS por perfil (leitura: autenticados ativos; escrita: ADMIN/EDITOR; `user_profiles.role` só ADMIN) — após a exportação
- [ ] Desabilitar signup público no painel Supabase (Auth → Providers → Email → "Allow new users to sign up")
- [ ] Página de recuperação de senha

## Etapa 3 — Calendário
- [ ] Feriados: Consciência Negra, feriados móveis (cálculo da Páscoa), MG e Betim (confirmar legislação)
- [ ] Revisar conversões de data (`parseISO` em vez de `new Date('YYYY-MM-DD')`)

## Etapa 4 — Eventos
- [ ] Substituir `eventos/id` pelo segmento dinâmico `eventos/[id]` usando o schema atual
- [ ] Aviso de conflito de data
- [ ] Cancelamento (migration aditiva: `cancelled_at`, `cancelled_by`, `cancel_reason`)

## Etapa 5 — Financeiro
- [x] Correção de `parseCurrency` (formato brasileiro)
- [ ] Função utilitária única de resumo financeiro (contratado/recebido/a receber/vencido) + testes
- [ ] Salvamento atômico evento+parcelas (função RPC no Postgres)

## Etapa 6 — Despesas
- [x] Limites de tamanho/linhas e perfil na importação
- [ ] Rejeitar linhas sem data em vez de usar a data de hoje; mostrar rejeitadas na prévia

## Etapa 7 — Notificações
- [ ] Implementar envio no cron com `alert_logs` + chave de idempotência (exige coluna/índice único — migration)

## Etapa 8 — Auditoria
- [ ] Tabela `audit_logs` + triggers (migration)

## Etapa 9/10 — Testes e documentação
- [ ] Configurar ESLint (`.eslintrc.json` com `next/core-web-vitals`)
- [ ] Vitest para `parseCurrency`, resumo financeiro, feriados
- [ ] Demais documentos de `docs/`
