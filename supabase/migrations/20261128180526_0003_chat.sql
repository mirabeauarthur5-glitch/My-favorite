create type public.message_kind as enum
  ('text','audio','image','file','location','challenge','link','gif','sticker');

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null unique,
  conversation_id  uuid not null default public.main_conversation_id()
                   references public.conversations (id) on delete cascade,
  sender_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind             public.message_kind not null default 'text',
  body             text check (body is null or char_length(body) <= 4000),
  media_id         uuid references public.media_assets (id) on delete set null,
  reply_to_id      uuid references public.messages (id) on delete set null,
  metadata         jsonb not null default '{}'::jsonb
                   check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) < 8192),
  edited_at        timestamptz,
  deleted_at       timestamptz,
  created_at       timestamptz not null default now()
);
create index messages_conv_created_idx on public.messages (conversation_id, created_at desc);
create index messages_body_trgm_idx on public.messages using gin (body extensions.gin_trgm_ops);
alter table public.messages enable row level security;

create policy "messages_select_members" on public.messages
  for select to authenticated using (public.is_member());

create policy "messages_insert_self" on public.messages
  for insert to authenticated
  with check (
    public.is_member()
    and sender_id = auth.uid()
    and (media_id is null or exists (
      select 1 from public.media_assets ma where ma.id = media_id and ma.owner_id = auth.uid()
    ))
  );

create policy "messages_update_own" on public.messages
  for update to authenticated
  using (public.is_member() and sender_id = auth.uid())
  with check (sender_id = auth.uid());

create or replace function public.guard_message_update()
returns trigger language plpgsql as $$
begin
  if new.sender_id <> old.sender_id or new.conversation_id <> old.conversation_id
     or new.kind <> old.kind or new.created_at <> old.created_at
     or new.client_id <> old.client_id
     or new.reply_to_id is distinct from old.reply_to_id then
    raise exception 'Modification non autorisée';
  end if;

  if old.deleted_at is not null then
    raise exception 'Message supprimé';
  end if;

  if new.deleted_at is not null then
    new.deleted_at := now();
    new.body := null;
    new.metadata := '{}'::jsonb;
    new.media_id := null;
    new.edited_at := old.edited_at;
    return new;
  end if;

  if new.media_id is distinct from old.media_id then
    raise exception 'Le média ne peut pas être remplacé';
  end if;

  if new.body is distinct from old.body then
    if old.kind not in ('text','link') then
      raise exception 'Seuls les messages texte sont modifiables';
    end if;
    if new.body is null or char_length(trim(new.body)) = 0 then
      raise exception 'Message vide';
    end if;
    new.edited_at := now();
  end if;
  return new;
end $$;

create trigger messages_guard_update before update on public.messages
  for each row execute function public.guard_message_update();

create or replace function public.guard_message_insert()
returns trigger language plpgsql as $$
begin
  new.created_at := now();
  new.edited_at := null;
  new.deleted_at := null;
  if new.kind in ('text','link') and (new.body is null or char_length(trim(new.body)) = 0) then
    raise exception 'Message vide';
  end if;
  if new.kind in ('audio','image','file') and new.media_id is null then
    raise exception 'Média manquant';
  end if;
  if new.kind = 'location' and not (
       new.metadata ? 'lat' and new.metadata ? 'lng'
       and (new.metadata->>'lat')::float between -90 and 90
       and (new.metadata->>'lng')::float between -180 and 180) then
    raise exception 'Localisation invalide';
  end if;
  return new;
end $$;

create trigger messages_guard_insert before insert on public.messages
  for each row execute function public.guard_message_insert();

create table public.message_reactions (
  message_id  uuid not null references public.messages (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  emoji       text not null check (char_length(emoji) between 1 and 16),
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;
create policy "reactions_select_members" on public.message_reactions
  for select to authenticated using (public.is_member());
create policy "reactions_insert_self" on public.message_reactions
  for insert to authenticated with check (public.is_member() and user_id = auth.uid());
create policy "reactions_update_self" on public.message_reactions
  for update to authenticated using (public.is_member() and user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "reactions_delete_self" on public.message_reactions
  for delete to authenticated using (public.is_member() and user_id = auth.uid());

create table public.conversation_reads (
  conversation_id    uuid not null references public.conversations (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  last_delivered_at  timestamptz not null default 'epoch',
  last_read_at       timestamptz not null default 'epoch',
  primary key (conversation_id, user_id)
);
alter table public.conversation_reads enable row level security;
create policy "reads_select_members" on public.conversation_reads
  for select to authenticated using (public.is_member());

create or replace function public.mark_conversation(p_delivered timestamptz, p_read timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_conv uuid := public.main_conversation_id();
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  insert into public.conversation_reads (conversation_id, user_id, last_delivered_at, last_read_at)
  values (v_conv, auth.uid(), least(coalesce(p_delivered, 'epoch'), now()),
          least(coalesce(p_read, 'epoch'), now()))
  on conflict (conversation_id, user_id) do update set
    last_delivered_at = greatest(public.conversation_reads.last_delivered_at, excluded.last_delivered_at),
    last_read_at = greatest(public.conversation_reads.last_read_at, excluded.last_read_at);
end $$;
revoke all on function public.mark_conversation(timestamptz, timestamptz) from public;
grant execute on function public.mark_conversation(timestamptz, timestamptz) to authenticated;

create or replace function public.search_messages(p_query text, p_limit int default 30)
returns setof public.messages
language sql stable security invoker set search_path = '' as $$
  select * from public.messages
  where deleted_at is null
    and char_length(trim(p_query)) >= 2
    and body ilike '%' || replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by created_at desc
  limit least(greatest(p_limit, 1), 50);
$$;
grant execute on function public.search_messages(text, int) to authenticated;
