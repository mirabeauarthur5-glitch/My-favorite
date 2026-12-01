-- MY FAVORITE — Profil, surnoms, « Parlons de lui », réglages (heures calmes), suppression de compte.
-- Idempotent autant que raisonnable. Ne crée aucune donnée.

---------------------------------------------------------------------------
-- 1. Rôle des membres : le compte « créateur » écrit « Parlons de {prénom} ».
---------------------------------------------------------------------------
alter table public.authorized_members
  add column if not exists role text not null default 'partner';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'authorized_members_role_check') then
    alter table public.authorized_members
      add constraint authorized_members_role_check check (role in ('creator', 'partner'));
  end if;
end $$;

-- Un seul créateur au plus.
create unique index if not exists authorized_members_one_creator
  on public.authorized_members (role) where role = 'creator';

-- À exécuter une fois par le responsable (service role) :
--   update public.authorized_members set role = 'creator' where email = '<adresse du créateur>';

create or replace function public.is_creator()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.authorized_members m
    where m.user_id = auth.uid() and m.role = 'creator'
  );
$$;
revoke all on function public.is_creator() from public, anon;
grant execute on function public.is_creator() to authenticated;

-- Permet à l'interface de savoir QUI est le créateur (authorized_members n'est pas lisible).
create or replace function public.creator_id()
returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.authorized_members m
  where public.is_member() and m.role = 'creator' and m.user_id is not null
  limit 1;
$$;
revoke all on function public.creator_id() from public, anon;
grant execute on function public.creator_id() to authenticated;

---------------------------------------------------------------------------
-- 2. Profils : bio, anniversaire (facultatif), « mes mots » (5 max).
---------------------------------------------------------------------------
create or replace function public.profile_words_ok(p text[])
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (
    coalesce(cardinality(p), 0) <= 5
    and not exists (select 1 from unnest(p) w where w is null or char_length(btrim(w)) not between 1 and 24)
  );
$$;

alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists birthday date;
alter table public.profiles add column if not exists words text[] not null default '{}';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_bio_len') then
    alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 280);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_words_ok') then
    alter table public.profiles add constraint profiles_words_ok check (public.profile_words_ok(words));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_birthday_range') then
    alter table public.profiles add constraint profiles_birthday_range
      check (birthday is null or birthday >= date '1900-01-01');
  end if;
end $$;

---------------------------------------------------------------------------
-- 3. Heures calmes (préférences de notification).
---------------------------------------------------------------------------
alter table public.notification_preferences add column if not exists quiet_start time;
alter table public.notification_preferences add column if not exists quiet_end time;
-- Note : notify_user() continue d'insérer la notification in-app ; l'envoi push
-- (pushed_at) doit sauter les notifications créées pendant [quiet_start, quiet_end).

---------------------------------------------------------------------------
-- 4. Surnoms.
---------------------------------------------------------------------------
create table if not exists public.nicknames (
  id           uuid primary key default gen_random_uuid(),
  proposer_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receiver_id  uuid not null references auth.users (id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 30),
  status       text not null default 'proposed' check (status in ('proposed', 'accepted', 'refused', 'revoked')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  check (proposer_id <> receiver_id)
);
alter table public.nicknames enable row level security;
create index if not exists nicknames_receiver_idx on public.nicknames (receiver_id, status, decided_at desc);

drop policy if exists "nicknames_select_members" on public.nicknames;
create policy "nicknames_select_members" on public.nicknames
  for select to authenticated using ((select public.is_member()));

drop policy if exists "nicknames_insert_proposer" on public.nicknames;
create policy "nicknames_insert_proposer" on public.nicknames
  for insert to authenticated with check (
    (select public.is_member())
    and proposer_id = (select auth.uid())
    and receiver_id = (select public.partner_id())
    and status = 'proposed'
    and decided_at is null
  );
-- Pas de politique UPDATE / DELETE : les transitions passent par nickname_action().

-- Limite douce : 5 propositions en attente au plus par personne.
create or replace function public.nicknames_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.label := btrim(new.label);
  if (select count(*) from public.nicknames
      where proposer_id = new.proposer_id and status = 'proposed') >= 5 then
    raise exception 'Trop de surnoms en attente' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists nicknames_before_insert on public.nicknames;
create trigger nicknames_before_insert before insert on public.nicknames
  for each row execute function public.nicknames_before_insert();

create or replace function public.nicknames_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  select coalesce(nullif(display_name, ''), 'Ton favori') into v_name from public.profiles where id = new.proposer_id;
  perform public.notify_user(new.receiver_id, 'nickname',
    v_name || ' te propose un surnom',
    '« ' || new.label || ' »', '/surnoms');
  return new;
end $$;

drop trigger if exists nicknames_after_insert on public.nicknames;
create trigger nicknames_after_insert after insert on public.nicknames
  for each row execute function public.nicknames_after_insert();

-- p_action : 'accept' | 'refuse' (destinataire) ; 'revoke' (auteur de la proposition).
create or replace function public.nickname_action(p_id uuid, p_action text)
returns public.nicknames
language plpgsql security definer set search_path = '' as $$
declare
  n public.nicknames;
  v_me uuid := auth.uid();
  v_name text;
begin
  if not public.is_member() then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into n from public.nicknames where id = p_id for update;
  if not found then raise exception 'Surnom introuvable' using errcode = 'P0002'; end if;

  if p_action in ('accept', 'refuse') then
    if n.receiver_id <> v_me then raise exception 'Seule la personne concernée peut répondre' using errcode = '42501'; end if;
    if n.status <> 'proposed' then raise exception 'Ce surnom a déjà reçu une réponse' using errcode = 'P0001'; end if;
    update public.nicknames
      set status = case when p_action = 'accept' then 'accepted' else 'refused' end, decided_at = now()
      where id = p_id returning * into n;

    if p_action = 'accept' then
      -- On garde les 5 surnoms acceptés les plus récents (l'actif + 4 anciens).
      delete from public.nicknames
      where id in (
        select id from public.nicknames
        where receiver_id = n.receiver_id and status = 'accepted'
        order by decided_at desc, created_at desc
        offset 5
      );
    end if;

    select coalesce(nullif(display_name, ''), 'Ton favori') into v_name from public.profiles where id = v_me;
    perform public.notify_user(n.proposer_id, 'nickname',
      case when p_action = 'accept' then v_name || ' a adopté ton surnom' else v_name || ' préfère garder un autre surnom' end,
      '« ' || n.label || ' »', '/surnoms');

  elsif p_action = 'revoke' then
    if n.proposer_id <> v_me then raise exception 'Seule la personne qui l''a proposé peut le retirer' using errcode = '42501'; end if;
    if n.status not in ('proposed', 'accepted') then raise exception 'Ce surnom n''est plus actif' using errcode = 'P0001'; end if;
    update public.nicknames set status = 'revoked', decided_at = now() where id = p_id returning * into n;
  else
    raise exception 'Action inconnue' using errcode = '22023';
  end if;

  return n;
end $$;
revoke all on function public.nickname_action(uuid, text) from public, anon;
grant execute on function public.nickname_action(uuid, text) to authenticated;

---------------------------------------------------------------------------
-- 5. « Parlons de lui » : sections écrites par le créateur sur lui-même.
---------------------------------------------------------------------------
create table if not exists public.about_sections (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  section     text not null check (section in ('portrait', 'passions', 'projets', 'ambitions', 'questions')),
  title       text not null default '' check (char_length(title) <= 80),
  body        text not null default '' check (char_length(body) <= 2000),
  position    integer not null default 0,
  updated_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  updated_at  timestamptz not null default now()
);
alter table public.about_sections enable row level security;
create index if not exists about_sections_subject_idx on public.about_sections (subject_id, section, position);

drop policy if exists "about_select_members" on public.about_sections;
create policy "about_select_members" on public.about_sections
  for select to authenticated using ((select public.is_member()));

drop policy if exists "about_insert_creator" on public.about_sections;
create policy "about_insert_creator" on public.about_sections
  for insert to authenticated with check (
    (select public.is_creator()) and subject_id = (select auth.uid()) and updated_by = (select auth.uid())
  );

drop policy if exists "about_update_creator" on public.about_sections;
create policy "about_update_creator" on public.about_sections
  for update to authenticated
  using ((select public.is_creator()) and subject_id = (select auth.uid()))
  with check ((select public.is_creator()) and subject_id = (select auth.uid()) and updated_by = (select auth.uid()));

drop policy if exists "about_delete_creator" on public.about_sections;
create policy "about_delete_creator" on public.about_sections
  for delete to authenticated using ((select public.is_creator()) and subject_id = (select auth.uid()));

drop trigger if exists about_sections_touch on public.about_sections;
create trigger about_sections_touch before update on public.about_sections
  for each row execute function public.touch_updated_at();

---------------------------------------------------------------------------
-- 6. Suppression de mon compte (données uniquement).
---------------------------------------------------------------------------
-- Reproduit ce que ferait la suppression de auth.users : pour chaque clé étrangère
-- d'une table publique vers auth.users(id), supprime (ON DELETE CASCADE / NO ACTION)
-- ou met à NULL (ON DELETE SET NULL) les lignes de l'appelant. Couvre donc aussi les
-- tables ajoutées par d'autres migrations, pourvu qu'elles référencent auth.users.
-- authorized_members.user_id est mis à NULL : l'adresse reste autorisée, l'espace
-- et le contenu de l'autre personne restent intacts.
--
-- Les fichiers du bucket private-media ne peuvent pas être supprimés en SQL :
-- l'interface les retire via l'API Storage AVANT d'appeler cette fonction.
-- La ligne auth.users elle-même exige la service role
-- (supabase.auth.admin.deleteUser) : à faire par le responsable si besoin.
-- Tant qu'elle existe, une reconnexion avec cette adresse aboutit à
-- « Ce compte n'a pas accès » (plus de profil, plus de lien membre).
create or replace function public.delete_my_account()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  r record;
begin
  if v_me is null or not public.is_member() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  for r in
    select c.conrelid::regclass as tbl, a.attname as col, c.confdeltype as act, a.attnotnull as notnull
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f'
      and c.confrelid = 'auth.users'::regclass
      and c.connamespace = 'public'::regnamespace
      and cardinality(c.conkey) = 1
      and c.conrelid <> 'public.authorized_members'::regclass
      and c.conrelid <> 'public.profiles'::regclass
    order by c.conrelid::regclass::text
  loop
    if r.act = 'n' and not r.notnull then
      execute format('update %s set %I = null where %I = $1', r.tbl, r.col, r.col) using v_me;
    else
      execute format('delete from %s where %I = $1', r.tbl, r.col) using v_me;
    end if;
  end loop;

  delete from public.profiles where id = v_me;
  update public.authorized_members set user_id = null where user_id = v_me;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

---------------------------------------------------------------------------
-- 7. « Encourager » un projet (le partenaire notifie le créateur).
---------------------------------------------------------------------------
-- notify_user() n'est pas exécutable par les clients : cette fonction l'enveloppe.
-- Limite : un encouragement par projet et par heure.
create or replace function public.encourage_project(p_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.about_sections;
  v_me uuid := auth.uid();
  v_name text;
begin
  if not public.is_member() then raise exception 'Accès refusé' using errcode = '42501'; end if;
  select * into a from public.about_sections where id = p_id;
  if not found or a.section <> 'projets' then raise exception 'Projet introuvable' using errcode = 'P0002'; end if;
  if a.subject_id = v_me then raise exception 'On ne s''encourage pas soi-même ici' using errcode = 'P0001'; end if;
  if exists (
    select 1 from public.notifications
    where user_id = a.subject_id and type = 'encourage' and link = '/lui#' || a.id::text
      and created_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  select coalesce(nullif(display_name, ''), 'Ton favori') into v_name from public.profiles where id = v_me;
  perform public.notify_user(a.subject_id, 'encourage',
    v_name || ' t''encourage',
    case when a.title <> '' then '« ' || a.title || ' »' else 'Pour ton projet' end,
    '/lui#' || a.id::text);
end $$;
revoke all on function public.encourage_project(uuid) from public, anon;
grant execute on function public.encourage_project(uuid) to authenticated;
