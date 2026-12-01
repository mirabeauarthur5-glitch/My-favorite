create type public.moment_kind as enum ('photo','audio','text','challenge','event');

create table public.moments (
  id                 uuid primary key default gen_random_uuid(),
  created_by         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind               public.moment_kind not null,
  title              text check (title is null or char_length(title) <= 120),
  body               text check (body is null or char_length(body) <= 4000),
  media_id           uuid references public.media_assets (id) on delete set null,
  source_message_id  uuid references public.messages (id) on delete set null,
  challenge_id       uuid references public.challenges (id) on delete set null,
  happened_on        date not null default (now() at time zone 'Africa/Brazzaville')::date,
  created_at         timestamptz not null default now(),
  constraint moment_has_content check (title is not null or body is not null or media_id is not null or challenge_id is not null)
);
create index moments_happened_idx on public.moments (happened_on desc, created_at desc);
alter table public.moments enable row level security;
create policy "moments_select_members" on public.moments
  for select to authenticated using (public.is_member());
create policy "moments_insert_self" on public.moments
  for insert to authenticated
  with check (
    public.is_member() and created_by = auth.uid()
    and (media_id is null or exists (select 1 from public.media_assets ma where ma.id = media_id))
  );
create policy "moments_update_own" on public.moments
  for update to authenticated using (public.is_member() and created_by = auth.uid())
  with check (created_by = auth.uid());
create policy "moments_delete_members" on public.moments
  for delete to authenticated using (public.is_member());

create type public.surprise_kind as enum ('note','letter','delayed','surprise');

create table public.surprises (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipient_id  uuid not null references auth.users (id) on delete cascade,
  kind          public.surprise_kind not null default 'note',
  title         text not null check (char_length(title) between 1 and 120),
  body          text check (body is null or char_length(body) <= 10000),
  media_id      uuid references public.media_assets (id) on delete set null,
  available_at  timestamptz not null default now(),
  cancelled_at  timestamptz,
  opened_at     timestamptz,
  notified_at   timestamptz,
  created_at    timestamptz not null default now(),
  constraint surprise_not_self check (sender_id <> recipient_id)
);
create index surprises_recipient_idx on public.surprises (recipient_id, available_at);
alter table public.surprises enable row level security;

create policy "surprises_select" on public.surprises
  for select to authenticated using (
    public.is_member() and (
      sender_id = auth.uid()
      or (recipient_id = auth.uid() and cancelled_at is null and available_at <= now())
    )
  );
create policy "surprises_insert_self" on public.surprises
  for insert to authenticated
  with check (
    public.is_member() and sender_id = auth.uid() and recipient_id = public.partner_id()
    and available_at <= now() + interval '2 years'
    and (media_id is null or exists (
      select 1 from public.media_assets ma where ma.id = media_id and ma.owner_id = auth.uid()))
  );
create policy "surprises_delete" on public.surprises
  for delete to authenticated using (
    public.is_member() and (
      sender_id = auth.uid()
      or (recipient_id = auth.uid() and cancelled_at is null and available_at <= now())
    )
  );

create or replace function public.cancel_surprise(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  update public.surprises set cancelled_at = now()
  where id = p_id and sender_id = auth.uid() and cancelled_at is null and opened_at is null;
  if not found then raise exception 'Surprise introuvable ou déjà ouverte'; end if;
end $$;
revoke all on function public.cancel_surprise(uuid) from public;
grant execute on function public.cancel_surprise(uuid) to authenticated;

create or replace function public.open_surprise(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  update public.surprises set opened_at = coalesce(opened_at, now())
  where id = p_id and recipient_id = auth.uid() and cancelled_at is null and available_at <= now();
end $$;
revoke all on function public.open_surprise(uuid) from public;
grant execute on function public.open_surprise(uuid) to authenticated;

create or replace function public.upcoming_surprises()
returns table (id uuid, kind public.surprise_kind, available_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.kind, s.available_at from public.surprises s
  where public.is_member() and s.recipient_id = auth.uid()
    and s.cancelled_at is null and s.available_at > now()
  order by s.available_at asc;
$$;
revoke all on function public.upcoming_surprises() from public;
grant execute on function public.upcoming_surprises() to authenticated;

create or replace function public.can_read_media(p_media_id uuid, p_owner uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member() and (
    p_owner = auth.uid()
    or not exists (
      select 1 from public.surprises s
      where s.media_id = p_media_id
        and (s.cancelled_at is not null or s.available_at > now())
    )
  );
$$;
revoke all on function public.can_read_media(uuid, uuid) from public;
grant execute on function public.can_read_media(uuid, uuid) to authenticated;

create policy "media_select_members" on public.media_assets
  for select to authenticated using (public.can_read_media(id, owner_id));

create or replace function public.can_read_media_path(p_path text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member() and (
    split_part(p_path, '/', 1) = auth.uid()::text
    or exists (
      select 1 from public.media_assets ma
      where ma.path = p_path and public.can_read_media(ma.id, ma.owner_id)
    )
  );
$$;
revoke all on function public.can_read_media_path(text) from public;
grant execute on function public.can_read_media_path(text) to authenticated;

create policy "media_objects_select_members" on storage.objects
  for select to authenticated
  using (bucket_id = 'private-media' and public.can_read_media_path(name));
