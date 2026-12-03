# Diagnóstico Técnico — 03/12/2026

Branch: `feature/melhoria-sistema-eventos` (a partir de `main` @ 22dda95, árvore limpa).
Escopo: análise do código. **O banco de produção não foi acessado nem alterado.**

## Validações executadas

| Comando | Resultado |
|---|---|
| `npx tsc --noEmit` | OK, sem erros (antes e depois das correções) |
| `npm run build` | OK — 18 rotas geradas |
| `npm run lint` | **Não executado**: não há configuração ESLint (`next lint` pede configuração interativa) |
| Testes automatizados | **Não existem** (sem Vitest/Playwright, sem script `test`) |

## Legenda
✅ Implementada e funcional · 🟡 Parcial · 🔴 Com problemas · ⚪ Não implementada · 🔍 Validar no ambiente real

## Funcionalidades

| Área | Status | Observação |
|---|---|---|
| Login (Supabase Auth) | ✅🔍 | `app/(auth)/login` |
| Proteção de rotas (middleware) | ✅ | Redireciona não autenticados para `/login` |
| Recuperação de senha | ⚪ | Rota `/forgot-password` listada no middleware mas não existe |
| Bloqueio de usuário desativado | ⚪ | `user_profiles` não tem campo `active` nos tipos |
| Cadastro público | 🔴 | `lib/supabase/auth.ts#signUp` existe (não referenciado por página). Desabilitar signup no painel do Supabase |
| Permissões no frontend | ✅ | `hooks/usePermissions.ts` |
| Permissões no servidor | 🟡 | `/api/users` verifica ADMIN; demais APIs só verificavam login → **corrigido** |
| RLS | 🔍 | Migration vazia; políticas reais desconhecidas (ver `docs/BANCO_DE_DADOS.md`) |
| Calendário anual/mensal/dia | ✅🔍 | `components/calendar/*` |
| Feriados | 🟡 | Só nacionais fixos em `lib/constants.ts`; faltam Consciência Negra (20/11), móveis (Carnaval, Sexta Santa, Corpus Christi), MG e Betim |
| Cadastro/edição de eventos | ✅🔍 | `EventForm`, `services/events.ts` |
| Rota `eventos/id` | 🔴 | Pasta literal `id` (não `[id]`) e usa **schema antigo** (`is_paid`, `MARKETING`, `FUNDO_CONTRATO`). Inacessível por ID; links dos e-mails `/eventos/{id}` dão 404. Não movida para `[id]` para não expor página desatualizada |
| Cancelamento de eventos | ⚪ | Não há status/registro de cancelamento |
| Parcelas | ✅🔍 | `InstallmentsForm`; atomicidade evento+parcelas a verificar |
| Valores monetários | 🔴 | `parseCurrency("1.234,56")` retornava 1,234 → **corrigido** |
| Despesas | ✅🔍 | `app/(dashboard)/despesas` |
| Importação Excel | 🟡 | Sem limite de tamanho, sem checagem de perfil, descartava valores > R$ 99.999 e datas fora de 2020–2030 → **corrigido**. Ainda usa data de hoje quando não encontra data (deveria rejeitar) |
| Relatórios | ✅🔍 | `services/reports.ts` |
| Exportação XLSX/CSV/PDF | 🔍 | Não verificado em detalhe |
| Cron de alertas | 🔴 | Não envia e-mails (TODO); aceitava `Bearer undefined` se `CRON_SECRET` ausente; devolvia parcelas na resposta → **segurança corrigida**, envio ainda pendente |
| E-mail (Microsoft Graph) | 🟡 | `lib/email.ts` usa `AZURE_*`/`EMAIL_FROM`, ausentes do `.env.example` → **documentado**. Resend e Nodemailer instalados mas não usados |
| `/api/email/send` | 🔴 | Qualquer usuário logado (inclusive VISUALIZADOR) podia enviar e-mail para qualquer destinatário com HTML injetável → **restrito a ADMIN, HTML escapado, destinatários validados** |
| Webhook WhatsApp | 🔴 | Sem validação de assinatura; logava o corpo inteiro (dados pessoais) → **desabilitado (503) sem token**, sem log |
| Auditoria | ⚪ | Não existe |
| Configurações | 🟡 | `configuracoes` e `configuracoes/email` |
| README | ⚪ | Vazio → **criado** |
| `components.py` | 🔴 | Cópia de `components.json` com extensão errada, sem referências. Mantido (remoção pendente de confirmação) |
| `supabase_backup/` | 🔍 | Edge Functions antigas, não usadas pelo build |

## Riscos principais (prioridade)
1. **RLS desconhecida** — se as tabelas permitirem escrita a qualquer autenticado, o VISUALIZADOR pode alterar dados via API REST do Supabase, ignorando a interface.
2. Alertas automáticos não enviam nada (cron só conta registros).
3. Sem testes automatizados.
4. Datas: conferir conversões `new Date('YYYY-MM-DD')` (interpretadas como UTC → podem aparecer no dia anterior).

## Análise do schema real (docs/schema_atual.json)

**Falhas críticas de RLS encontradas** (correção preparada em `supabase/migrations/002_seguranca_rls.sql`, **não aplicada**):
1. Qualquer usuário logado podia alterar o próprio `role` para ADMIN (política de UPDATE do próprio perfil sem restringir coluna).
2. `contract_installments` e `expenses` com SELECT para `public` → visitantes **sem login** podiam ler valores com a chave anon (que é pública).
3. `whatsapp_authorized_numbers` e `whatsapp_conversation_logs` com RLS **desligado**.
4. `holidays`: qualquer usuário podia editar/apagar feriados.
5. `event_history` e `alert_logs`: qualquer usuário podia inserir registros falsos.
6. Views (`event_financial_summary` etc.) ignoram RLS por padrão.
7. Funções SECURITY DEFINER sem `search_path` fixo verificado.

Outras observações:
- `events` ainda tem colunas legadas `is_paid` e `contract_due_date` (usadas pela página antiga `eventos/id`). Mantidas.
- Existem enums antigos (`event_type` MARKETING/FUNDO_CONTRATO, `reservation_status` SEM_RESERVA) e novos (`_v2`). Confirmar qual a coluna usa: `select atttypid::regtype from pg_attribute where attrelid='events'::regclass and attname in ('event_type','reservation_status');`
- `expense_category` tem 18 valores no banco; a interface usa 3. Nada a mudar.
- Não há coluna de usuário ativo/inativo, nem de cancelamento de evento.
