create table public.notification_preferences (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  messages      boolean not null default true,
  challenges    boolean not null default true,
  surprises     boolean not null default true,
  push_enabled  boolean not null default false,
  updated_at    timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
create policy "prefs_select_own" on public.notification_preferences
  for select to authenticated using (user_id = auth.uid() and public.is_member());
create policy "prefs_insert_own" on public.notification_preferences
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());
create policy "prefs_update_own" on public.notification_preferences
  for update to authenticated using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid());
create trigger prefs_touch before update on public.notification_preferences
  for each row execute function public.touch_updated_at();

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  user_agent  text check (char_length(user_agent) <= 300),
  created_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy "push_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid() and public.is_member());
create policy "push_insert_own" on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid() and public.is_member());
create policy "push_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid() and public.is_member());

create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  type        text not null check (type in ('challenge','challenge_done','surprise','moment')),
  title       text not null check (char_length(title) <= 120),
  body        text check (char_length(body) <= 300),
  link        text check (link like '/%'),
  read_at     timestamptz,
  pushed_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid() and public.is_member());
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (user_id = auth.uid() and public.is_member())
  with check (user_id = auth.uid());
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (user_id = auth.uid() and public.is_member());
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.notify_user(
  p_user uuid, p_type text, p_title text, p_body text, p_link text
) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.notification_preferences;
begin
  if p_user is null then return; end if;
  select * into p from public.notification_preferences where user_id = p_user;
  if found then
    if p_type in ('challenge','challenge_done') and not p.challenges then return; end if;
    if p_type = 'surprise' and not p.surprises then return; end if;
  end if;
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user, p_type, p_title, p_body, p_link);
end $$;
revoke all on function public.notify_user(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.on_challenge_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.challenges;
begin
  select * into c from public.challenges where id = new.challenge_id;
  if new.type = 'proposed' then
    perform public.notify_user(c.assignee_id, 'challenge', 'Nouveau challenge', left(c.prompt, 140), '/challenges');
  elsif new.type = 'completed' then
    perform public.notify_user(c.created_by, 'challenge_done', 'Challenge relevé', left(c.prompt, 140), '/challenges');
  end if;
  return new;
end $$;
create trigger challenge_events_notify after insert on public.challenge_events
  for each row execute function public.on_challenge_event();

create or replace function public.release_due_surprises()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in
    select id, recipient_id from public.surprises
    where notified_at is null and cancelled_at is null and available_at <= now()
    for update skip locked
  loop
    perform public.notify_user(r.recipient_id, 'surprise', 'Une surprise t''attend', null, '/surprises');
    update public.surprises set notified_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.release_due_surprises() from public, anon, authenticated;

create or replace function public.on_surprise_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.available_at <= now() then
    perform public.notify_user(new.recipient_id, 'surprise', 'Une surprise t''attend', null, '/surprises');
    update public.surprises set notified_at = now() where id = new.id;
  end if;
  return new;
end $$;
create trigger surprises_notify after insert on public.surprises
  for each row execute function public.on_surprise_insert();
