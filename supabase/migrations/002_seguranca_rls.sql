-- =====================================================================
-- 002_seguranca_rls.sql — Correção de políticas de acesso (RLS)
-- Baseado em docs/schema_atual.json (exportado em 03/12/2026).
--
-- NÃO ALTERA NEM APAGA DADOS. Apenas troca políticas de acesso,
-- liga RLS onde estava desligado e adiciona uma trava contra
-- autopromoção a ADMIN.
--
-- ANTES DE APLICAR: backup, teste em projeto de desenvolvimento e
-- autorização do responsável. Rodar inteiro (é uma transação).
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1) CRÍTICO: qualquer usuário podia mudar o próprio "role" para ADMIN
--    (política "Users can update own profile" não restringe colunas).
--    Trigger bloqueia alteração de role por quem não é ADMIN.
-- ---------------------------------------------------------------------
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- auth.uid() nulo = service_role / SQL Editor (operações administrativas)
  if auth.uid() is not null and new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Você não possui permissão para alterar o perfil de acesso.';
  end if;

  -- Impede remover o último ADMIN
  if old.role = 'ADMIN' and new.role <> 'ADMIN'
     and (select count(*) from public.user_profiles where role = 'ADMIN') <= 1 then
    raise exception 'Não é possível remover o último administrador.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_self_escalation on public.user_profiles;
create trigger trg_prevent_role_self_escalation
  before update on public.user_profiles
  for each row execute function public.prevent_role_self_escalation();

-- Inserção de perfis: só ADMIN (criação de usuário usa service_role na API
-- e o trigger handle_new_user é SECURITY DEFINER, então continuam funcionando).
drop policy if exists "Service can insert profiles" on public.user_profiles;
drop policy if exists "Users can insert their own profile" on public.user_profiles;
create policy "Admins can insert profiles" on public.user_profiles
  for insert to authenticated with check (public.is_admin());

-- Políticas duplicadas
drop policy if exists "Users can view all profiles" on public.user_profiles;
drop policy if exists "Users can update own profile" on public.user_profiles;
-- Mantidas: "Profiles are viewable by authenticated users",
-- "Users can update their own profile" (próprio ou admin), "Only admins can update roles",
-- "Only admins can delete profiles".

-- ---------------------------------------------------------------------
-- 2) CRÍTICO: parcelas e despesas tinham SELECT para "public"
--    (inclui visitantes não logados com a chave anon, que é pública).
-- ---------------------------------------------------------------------
drop policy if exists "Todos podem ver parcelas" on public.contract_installments;
create policy "Autenticados podem ver parcelas" on public.contract_installments
  for select to authenticated using (true);

drop policy if exists "Todos podem ver despesas" on public.expenses;
create policy "Autenticados podem ver despesas" on public.expenses
  for select to authenticated using (true);

-- Escrita: recria restrita a "authenticated" usando a função existente
drop policy if exists "Admins e Editors podem inserir parcelas" on public.contract_installments;
drop policy if exists "Admins e Editors podem atualizar parcelas" on public.contract_installments;
drop policy if exists "Admins e Editors podem deletar parcelas" on public.contract_installments;
create policy "Admins e Editors podem inserir parcelas" on public.contract_installments
  for insert to authenticated with check (public.is_editor_or_admin());
create policy "Admins e Editors podem atualizar parcelas" on public.contract_installments
  for update to authenticated using (public.is_editor_or_admin()) with check (public.is_editor_or_admin());
create policy "Admins e Editors podem deletar parcelas" on public.contract_installments
  for delete to authenticated using (public.is_editor_or_admin());

drop policy if exists "Admins e Editors podem inserir despesas" on public.expenses;
drop policy if exists "Admins e Editors podem atualizar despesas" on public.expenses;
drop policy if exists "Admins podem deletar despesas" on public.expenses;
create policy "Admins e Editors podem inserir despesas" on public.expenses
  for insert to authenticated with check (public.is_editor_or_admin());
create policy "Admins e Editors podem atualizar despesas" on public.expenses
  for update to authenticated using (public.is_editor_or_admin()) with check (public.is_editor_or_admin());
create policy "Admins podem deletar despesas" on public.expenses
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------
-- 3) CRÍTICO: tabelas do WhatsApp sem RLS (leitura/escrita aberta via API).
--    Sem políticas = só service_role acessa.
-- ---------------------------------------------------------------------
alter table public.whatsapp_authorized_numbers enable row level security;
alter table public.whatsapp_conversation_logs  enable row level security;

-- ---------------------------------------------------------------------
-- 4) Feriados: política "manageable by authenticated" deixava qualquer
--    usuário (inclusive VISUALIZADOR) editar/apagar feriados.
-- ---------------------------------------------------------------------
drop policy if exists "Holidays manageable by authenticated" on public.holidays;
drop policy if exists "Holidays viewable by all" on public.holidays;   -- duplicada

-- ---------------------------------------------------------------------
-- 5) Logs: usuários comuns não podem forjar histórico/alertas.
--    O histórico é gravado pelo trigger log_event_changes (SECURITY DEFINER).
-- ---------------------------------------------------------------------
drop policy if exists "Event history is inserted by system" on public.event_history;

drop policy if exists "Alert logs insertable" on public.alert_logs;
create policy "Admins can insert alert logs" on public.alert_logs
  for insert to authenticated with check (public.is_admin());
drop policy if exists "Alert logs viewable by authenticated" on public.alert_logs;
-- Mantida: "Alert logs viewable by editors and admins"

drop policy if exists "Settings viewable by all" on public.system_settings; -- duplicada

-- ---------------------------------------------------------------------
-- 6) Views: por padrão ignoram RLS (rodam como o dono). Fazer respeitar
--    as permissões de quem consulta e tirar acesso de visitantes.
--    (security_invoker exige PostgreSQL 15+, padrão no Supabase atual.)
-- ---------------------------------------------------------------------
alter view public.event_financial_summary set (security_invoker = true);
alter view public.events_current_month    set (security_invoker = true);
alter view public.installments_due        set (security_invoker = true);
alter view public.monthly_summary         set (security_invoker = true);
alter view public.pending_contracts       set (security_invoker = true);

revoke all on public.event_financial_summary, public.events_current_month,
              public.installments_due, public.monthly_summary,
              public.pending_contracts from anon;

-- ---------------------------------------------------------------------
-- 7) Funções SECURITY DEFINER com search_path fixo (evita sequestro de
--    search_path). Não altera a lógica das funções.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.sig);
  end loop;
end $$;

commit;

-- =====================================================================
-- VERIFICAÇÃO (rodar depois, somente leitura)
-- select tablename, policyname, cmd, roles from pg_policies
--   where schemaname='public' order by tablename;
-- =====================================================================
