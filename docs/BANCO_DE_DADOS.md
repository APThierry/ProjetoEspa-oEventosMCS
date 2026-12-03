# Banco de Dados (Supabase / PostgreSQL)

`supabase/migrations/001_initial_schema.sql` está **vazio**. Isso não significa que o banco esteja vazio.
**Não execute scripts de criação/recriação nem `supabase db reset` no projeto remoto.**

## Tabelas conhecidas pelo código
`user_profiles`, `events`, `contract_installments`, `expenses`, `holidays`, `alert_logs`, `system_settings`.

## Consultas SOMENTE LEITURA para inspecionar o schema
Rode no SQL Editor do Supabase e salve o resultado em `docs/schema_atual/` (sem dados de usuários).

```sql
-- Tabelas e colunas
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns where table_schema = 'public'
order by table_name, ordinal_position;

-- Enums
select t.typname, e.enumlabel from pg_type t
join pg_enum e on e.enumtypid = t.oid order by t.typname, e.enumsortorder;

-- RLS habilitado por tabela
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';

-- Políticas RLS
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public';

-- Funções, triggers e índices
select proname, prosecdef from pg_proc where pronamespace = 'public'::regnamespace;
select event_object_table, trigger_name, action_statement from information_schema.triggers where trigger_schema='public';
select tablename, indexname, indexdef from pg_indexes where schemaname = 'public';
```

Alternativa: `npx supabase db dump --schema-only` (apenas estrutura) para versionar como baseline.

## Regras para migrations
Backup → revisão do SQL → teste em projeto de desenvolvimento → autorização explícita → aplicação. Sempre aditivas (`add column if not exists`, `create index if not exists`), nunca `DROP`/`TRUNCATE`.
