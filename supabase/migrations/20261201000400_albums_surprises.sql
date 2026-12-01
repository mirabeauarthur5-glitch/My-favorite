-- MY FAVORITE — albums de moments, favoris par personne, surprises anonymes
-- et édition des surprises programmées.
-- Idempotent autant que possible. À relire puis appliquer par le lead.

-- ---------------------------------------------------------------------------
-- Albums
-- ---------------------------------------------------------------------------
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 80),
  cover_moment_id uuid references public.moments(id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.album_moments (
  album_id uuid not null references public.albums(id) on delete cascade,
  moment_id uuid not null references public.moments(id) on delete cascade,
  added_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (album_id, moment_id)
);
create index if not exists album_moments_moment_idx on public.album_moments (moment_id);
create index if not exists albums_created_at_idx on public.albums (created_at desc);

alter table public.albums enable row level security;
alter table public.album_moments enable row level security;

-- Les deux membres lisent ; seul·e le·la créateur·rice modifie ou supprime.
drop policy if exists albums_select_members on public.albums;
create policy albums_select_members on public.albums
  for select to authenticated using ((select public.is_member()));

drop policy if exists albums_insert_self on public.albums;
create policy albums_insert_self on public.albums
  for insert to authenticated
  with check ((select public.is_member()) and created_by = (select auth.uid()));

drop policy if exists albums_update_creator on public.albums;
create policy albums_update_creator on public.albums
  for update to authenticated
  using ((select public.is_member()) and created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

drop policy if exists albums_delete_creator on public.albums;
create policy albums_delete_creator on public.albums
  for delete to authenticated
  using ((select public.is_member()) and created_by = (select auth.uid()));

-- Les deux membres lisent et ajoutent des moments à n'importe quel album.
-- Retirer : la personne qui a ajouté le moment, ou le·la créateur·rice de l'album.
drop policy if exists album_moments_select_members on public.album_moments;
create policy album_moments_select_members on public.album_moments
  for select to authenticated using ((select public.is_member()));

drop policy if exists album_moments_insert_members on public.album_moments;
create policy album_moments_insert_members on public.album_moments
  for insert to authenticated
  with check ((select public.is_member()) and added_by = (select auth.uid()));

drop policy if exists album_moments_delete on public.album_moments;
create policy album_moments_delete on public.album_moments
  for delete to authenticated
  using (
    (select public.is_member()) and (
      added_by = (select auth.uid())
      or exists (select 1 from public.albums a where a.id = album_moments.album_id and a.created_by = (select auth.uid()))
    )
  );

-- ---------------------------------------------------------------------------
-- Favoris (propres à chaque personne, non visibles par l'autre)
-- ---------------------------------------------------------------------------
create table if not exists public.moment_favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  moment_id uuid not null references public.moments(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, moment_id)
);
create index if not exists moment_favorites_moment_idx on public.moment_favorites (moment_id);

alter table public.moment_favorites enable row level security;

drop policy if exists moment_favorites_select_own on public.moment_favorites;
create policy moment_favorites_select_own on public.moment_favorites
  for select to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));

drop policy if exists moment_favorites_insert_own on public.moment_favorites;
create policy moment_favorites_insert_own on public.moment_favorites
  for insert to authenticated
  with check ((select public.is_member()) and user_id = (select auth.uid()));

drop policy if exists moment_favorites_delete_own on public.moment_favorites;
create policy moment_favorites_delete_own on public.moment_favorites
  for delete to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Surprises : option anonyme + édition tant que programmée
-- ---------------------------------------------------------------------------
alter table public.surprises add column if not exists anonymous boolean not null default false;

-- Pas de policy UPDATE générique : l'édition passe par cette fonction, limitée
-- à l'expéditeur·rice et aux surprises encore programmées (non livrées, non annulées).
create or replace function public.update_scheduled_surprise(
  p_id uuid,
  p_title text,
  p_body text,
  p_available_at timestamptz
) returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  if p_title is null or char_length(trim(p_title)) = 0 then raise exception 'Donne-lui un titre'; end if;
  if char_length(p_title) > 120 then raise exception 'Titre trop long'; end if;
  if p_body is not null and char_length(p_body) > 10000 then raise exception 'Message trop long'; end if;
  if p_available_at is null or p_available_at <= now() + interval '1 minute' then
    raise exception 'Choisis une date dans le futur';
  end if;
  if p_available_at > now() + interval '2 years' then raise exception 'Date trop lointaine'; end if;

  update public.surprises
     set title = trim(p_title),
         body = nullif(trim(coalesce(p_body, '')), ''),
         available_at = p_available_at
   where id = p_id
     and sender_id = auth.uid()
     and cancelled_at is null
     and opened_at is null
     and notified_at is null
     and available_at > now();
  if not found then raise exception 'Cette surprise n''est plus modifiable'; end if;
end $$;

revoke all on function public.update_scheduled_surprise(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.update_scheduled_surprise(uuid, text, text, timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime : les albums se rafraîchissent chez l'autre membre
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'album_moments') then
    alter publication supabase_realtime add table public.album_moments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'albums') then
    alter publication supabase_realtime add table public.albums;
  end if;
end $$;
