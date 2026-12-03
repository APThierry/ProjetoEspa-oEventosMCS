# Progresso

| Item | Estado |
|---|---|
| Diagnóstico inicial | Concluído |
| Revisão de autenticação | Em andamento |
| Revisão de permissões (APIs) | Concluído para APIs existentes |
| Revisão do Supabase / RLS | Migration 002 aplicada (03/12/2026). Validado: políticas sem "public" e bloqueio de autopromoção a ADMIN. Acesso anônimo bloqueado (testado). Teste por perfil (ADMIN/EDITOR/VISUALIZADOR) aprovado no site local. Concluído |
| Calendário anual / mensal | Necessita de validação |
| Feriados | Pendente |
| Cadastro de eventos | Necessita de validação |
| Página de detalhe do evento | Pendente (`eventos/id` obsoleta) |
| Parcelas / pagamentos | Necessita de validação |
| Valores monetários | Concluído (`parseCurrency`) |
| Despesas / importação Excel | Em andamento |
| Dashboard / Relatórios / Exportações | Necessita de validação |
| Alertas por e-mail | Pendente (cron não envia) |
| Auditoria | Pendente |
| Testes | Pendente (sem framework) |
| Build | Concluído (`npm run build` OK em 03/12/2026) |
| Documentação | Em andamento |
| Preparação para deploy | Pendente |

## Decisões
- Banco de produção não acessado; nenhuma migration aplicada.
- `eventos/id` não renomeada para `[id]` porque usa campos antigos (`is_paid`, `MARKETING`).
- `components.py` mantido até confirmação.
- Provedor de e-mail ativo no código: Microsoft Graph (`AZURE_*`).
