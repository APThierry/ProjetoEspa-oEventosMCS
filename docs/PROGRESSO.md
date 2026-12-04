# Progresso

| Item | Estado |
|---|---|
| Diagnóstico inicial | Concluído |
| Revisão de autenticação | Em andamento |
| Revisão de permissões (APIs) | Concluído para APIs existentes |
| Revisão do Supabase / RLS | Migration 002 aplicada (03/12/2026). Validado: políticas sem "public" e bloqueio de autopromoção a ADMIN. Acesso anônimo bloqueado (testado). Teste por perfil (ADMIN/EDITOR/VISUALIZADOR) aprovado no site local. Concluído |
| Calendário anual / mensal | Necessita de validação |
| Feriados | Calculados em código (`lib/holidays.ts`) para qualquer ano: nacionais, Consciência Negra (desde 2024), Sexta-feira Santa, Carnaval e Corpus Christi (pontos facultativos). Feriados da tabela `holidays` continuam valendo e prevalecem na mesma data. Municipais de Betim/MG: aguardando confirmação. Validado na tela pelo usuário em 04/12/2026 |
| Cadastro de eventos | Necessita de validação |
| Página de detalhe do evento | `eventos/[id]` refeita com dados atuais, parcelas, resumo financeiro e histórico. Validada na tela pelo usuário em 04/12/2026 |
| Parcelas / pagamentos | Necessita de validação |
| Valores monetários | Concluído (`parseCurrency`) |
| Despesas / importação Excel | Em andamento |
| Dashboard / Relatórios / Exportações | Necessita de validação |
| Alertas por e-mail | Implementado e testado em simulação com dados reais (03/12/2026). Envio real desligado até `ALERTS_ENABLED=true` na Vercel |
| Auditoria | Pendente |
| Testes | Vitest configurado (`npm test`): 22 testes de datas, alertas, moeda, resumo financeiro (`lib/finance.ts`) e feriados (`lib/holidays.ts`) |
| Build | Concluído (`npm run build` OK em 03/12/2026) |
| Documentação | Em andamento |
| Preparação para deploy | Pendente |

## Decisões
- Resumo financeiro do evento calculado só a partir das parcelas (`lib/finance.ts`, em centavos). A coluna legada `events.is_paid` não é mais usada na interface.
- Alertas: um e-mail diário por destinatário (ADMIN/EDITOR com "receber alertas"). Parcela a vencer (até 10 dias) avisada uma vez; vencida reavisada a cada 7 dias; até 3 tentativas em caso de falha.
- Middleware não intercepta mais `/api/cron` (antes redirecionava para /login, então o cron nunca rodava).
- Banco de produção: só a migration 002 foi aplicada, pelo responsável, em 03/12/2026. Nenhum dado existente foi alterado.
- `eventos/id` renomeada para `eventos/[id]` e reescrita sem os campos antigos (`is_paid`, `MARKETING`).
- `components.py` mantido até confirmação.
- Provedor de e-mail ativo no código: Microsoft Graph (`AZURE_*`).
- Feriados não são gravados no banco: calculados na tela e mesclados com a tabela `holidays` (nada inserido ou alterado).
- Calendário anual filtra eventos pelo texto `YYYY-MM-DD` (antes, `new Date` podia jogar eventos de 1º de janeiro para o ano anterior).
