-- La page Surnoms s'abonne aux changements de nicknames : on l'ajoute à la publication temps réel.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'nicknames') then
    alter publication supabase_realtime add table public.nicknames;
  end if;
end $$;
