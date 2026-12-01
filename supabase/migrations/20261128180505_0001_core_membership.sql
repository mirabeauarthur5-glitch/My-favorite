create extension if not exists pg_trgm with schema extensions;

create table public.authorized_members (
  email       text primary key check (email = lower(email) and email like '%@%'),
  user_id     uuid unique references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
alter table public.authorized_members enable row level security;

create or replace function public.enforce_two_members()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.authorized_members) >= 2 then
    raise exception 'MY FAVORITE accepte au maximum deux membres autorisés';
  end if;
  return new;
end $$;

create trigger authorized_members_max_two
  before insert on public.authorized_members
  for each row execute function public.enforce_two_members();

create or replace function public.is_member()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.authorized_members m
    where m.user_id = auth.uid()
  );
$$;
revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

create or replace function public.partner_id()
returns uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.authorized_members m
  where m.user_id is not null and m.user_id <> auth.uid()
  limit 1;
$$;
revoke all on function public.partner_id() from public;
grant execute on function public.partner_id() to authenticated;

create or replace function public.email_is_authorized(p_email text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.authorized_members where email = lower(trim(p_email)));
$$;
revoke all on function public.email_is_authorized(text) from public, anon, authenticated;
grant execute on function public.email_is_authorized(text) to service_role;

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 40),
  avatar_path   text,
  show_presence boolean not null default true,
  show_read_receipts boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "profiles_select_members" on public.profiles
  for select to authenticated using (public.is_member());
create policy "profiles_update_self" on public.profiles
  for update to authenticated using (id = auth.uid() and public.is_member())
  with check (id = auth.uid());

create or replace function public.handle_auth_user_created()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.authorized_members where email = lower(new.email)) then
    raise exception 'Adresse non autorisée pour MY FAVORITE';
  end if;
  update public.authorized_members set user_id = new.id where email = lower(new.email);
  insert into public.profiles (id, display_name)
    values (new.id, split_part(new.email, '@', 1))
    on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_auth_user_created();

create table public.conversations (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default 'MY FAVORITE',
  created_at  timestamptz not null default now()
);
alter table public.conversations enable row level security;
create policy "conversations_select_members" on public.conversations
  for select to authenticated using (public.is_member());

insert into public.conversations (title) values ('MY FAVORITE');

create or replace function public.main_conversation_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.conversations order by created_at asc limit 1;
$$;
revoke all on function public.main_conversation_id() from public;
grant execute on function public.main_conversation_id() to authenticated;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
