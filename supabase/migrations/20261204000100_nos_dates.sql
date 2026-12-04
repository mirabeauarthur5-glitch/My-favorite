-- MY FAVORITE — « Nos dates » : début du couple, dates qui reviennent chaque année, dates ponctuelles.
-- Additif uniquement : une table, ses règles RLS, la publication temps réel. Ne crée aucune donnée.

create table if not exists public.couple_dates (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('together', 'yearly', 'once')),
  title       text not null check (char_length(btrim(title)) between 1 and 60),
  on_date     date not null check (on_date between date '1900-01-01' and date '2200-12-31'),
  created_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Une seule date de début pour le couple.
create unique index if not exists couple_dates_one_together on public.couple_dates (kind) where kind = 'together';
create index if not exists couple_dates_on_date on public.couple_dates (on_date);

alter table public.couple_dates enable row level security;

-- Calendrier commun : les deux membres lisent, ajoutent, corrigent et retirent.
drop policy if exists "couple_dates_select_members" on public.couple_dates;
create policy "couple_dates_select_members" on public.couple_dates
  for select to authenticated using (public.is_member());
drop policy if exists "couple_dates_insert_self" on public.couple_dates;
create policy "couple_dates_insert_self" on public.couple_dates
  for insert to authenticated with check (public.is_member() and created_by = auth.uid());
drop policy if exists "couple_dates_update_members" on public.couple_dates;
create policy "couple_dates_update_members" on public.couple_dates
  for update to authenticated using (public.is_member()) with check (public.is_member());
drop policy if exists "couple_dates_delete_members" on public.couple_dates;
create policy "couple_dates_delete_members" on public.couple_dates
  for delete to authenticated using (public.is_member());

-- L'auteur d'origine ne change pas lors d'une correction.
create or replace function public.couple_dates_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.couple_dates_guard() from public, anon, authenticated;

drop trigger if exists couple_dates_guard on public.couple_dates;
create trigger couple_dates_guard before update on public.couple_dates
  for each row execute function public.couple_dates_guard();

-- Garde-fou : 200 dates au plus.
create or replace function public.couple_dates_cap()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.couple_dates) >= 200 then
    raise exception 'Trop de dates enregistrées.';
  end if;
  return new;
end $$;
revoke execute on function public.couple_dates_cap() from public, anon, authenticated;

drop trigger if exists couple_dates_cap on public.couple_dates;
create trigger couple_dates_cap before insert on public.couple_dates
  for each row execute function public.couple_dates_cap();

grant select, insert, update, delete on public.couple_dates to authenticated;
revoke all on public.couple_dates from anon;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'couple_dates') then
    alter publication supabase_realtime add table public.couple_dates;
  end if;
end $$;
