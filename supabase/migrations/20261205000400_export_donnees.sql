-- Copie des données (audit du 2026-12-05) : Supabase gratuit ne fait aucune sauvegarde.
-- export_backup(secret) renvoie toutes les tables publiques en JSON (sauf push_subscriptions).
-- Le secret est dans Vault, jamais dans le dépôt :
--   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'backup_export_secret');
-- Appel : POST /rest/v1/rpc/export_backup {"p_secret": "..."} avec la clé anon.
-- Les photos (Storage) ne sont pas incluses.
create or replace function public.export_backup(p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
  v_tables jsonb := '{}'::jsonb;
  v_rows jsonb;
  t text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'backup_export_secret';
  if v_secret is null or p_secret is null or p_secret <> v_secret then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname <> 'push_subscriptions'
    order by 1
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into v_rows;
    v_tables := v_tables || jsonb_build_object(t, v_rows);
  end loop;
  return jsonb_build_object('app', 'my-favorite', 'exported_at', now(), 'tables', v_tables);
end
$$;

revoke all on function public.export_backup(text) from public;
grant execute on function public.export_backup(text) to anon, authenticated;
