-- MY FAVORITE — envoi des notifications push.
--
-- Fonctionnement :
--   1. Une ligne arrive dans public.notifications (via notify_user).
--   2. Un déclencheur appelle (pg_net, asynchrone) la route https://<site>/api/push/dispatch
--      avec un secret partagé. Une tâche pg_cron fait la même chose chaque minute en filet
--      de sécurité, seulement s'il reste des notifications non poussées.
--   3. La route appelle push_claim(secret) : la fonction réserve les notifications à pousser
--      (pushed_at = now()), en respectant préférences et heures calmes, et renvoie les
--      abonnements correspondants. La route envoie les push avec les clés VAPID.
--
-- Le secret et l'URL sont lus dans Vault (noms 'push_dispatch_secret' et 'push_dispatch_url'),
-- à créer une fois hors migration :
--   select vault.create_secret('<secret>', 'push_dispatch_secret');
--   select vault.create_secret('https://<site>/api/push/dispatch', 'push_dispatch_url');

create extension if not exists pg_net;

-- Préférences : notifications de messages (déjà présent) ; on ajoute le contrôle push par type.
-- notify_user filtre déjà messages / défis / surprises ; on y ajoute le type 'message'.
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
    if p_type = 'message' and not p.messages then return; end if;
  end if;
  insert into public.notifications (user_id, type, title, body, link)
  values (p_user, p_type, p_title, p_body, p_link);
end $$;
revoke all on function public.notify_user(uuid, text, text, text, text) from public, anon, authenticated;

-- Nouveau message → notification à l'autre, regroupée : une seule notification non lue
-- de type 'message' à la fois (la suivante attend que la précédente soit lue).
create or replace function public.on_message_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_to uuid;
  v_name text;
  v_body text;
begin
  select m.user_id into v_to from public.authorized_members m
   where m.user_id is not null and m.user_id <> new.sender_id limit 1;
  if v_to is null then return null; end if;
  if exists (select 1 from public.notifications n
             where n.user_id = v_to and n.type = 'message' and n.read_at is null) then
    return null;
  end if;
  select coalesce(nullif(display_name, ''), 'Ton favori') into v_name from public.profiles where id = new.sender_id;
  v_body := case new.kind::text
    when 'text' then left(coalesce(new.body, ''), 140)
    when 'audio' then 'Message vocal'
    when 'image' then 'Photo'
    when 'file' then 'Fichier'
    when 'location' then 'Position partagée'
    else 'Nouveau message'
  end;
  perform public.notify_user(v_to, 'message', v_name, v_body, '/chat');
  return null;
exception when others then
  return null; -- une notification ne doit jamais empêcher l'envoi d'un message
end $$;
revoke all on function public.on_message_notify() from public, anon, authenticated;

drop trigger if exists on_message_notify on public.messages;
create trigger on_message_notify after insert on public.messages
  for each row execute function public.on_message_notify();

-- Lecture du secret partagé (Vault).
create or replace function public.push_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_secret is not null and length(p_secret) >= 32 and exists (
    select 1 from vault.decrypted_secrets s
    where s.name = 'push_dispatch_secret' and s.decrypted_secret = p_secret
  );
$$;
revoke all on function public.push_secret_ok(text) from public, anon, authenticated;

-- Réserve les notifications à pousser et renvoie un envoi par abonnement.
-- Appelée par la route serveur avec la clé publique (rôle anon) + le secret.
create or replace function public.push_claim(p_secret text)
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text,
  notification_id uuid, type text, title text, body text, link text
)
language plpgsql security definer set search_path = '' as $$
declare v_now_local time := (now() at time zone 'Africa/Brazzaville')::time;
begin
  if not public.push_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with claimed as (
    update public.notifications n
       set pushed_at = now()
     where n.id in (
       select n2.id from public.notifications n2
        where n2.pushed_at is null
          and n2.created_at > now() - interval '1 hour'
        order by n2.created_at
        limit 50
        for update skip locked
     )
    returning n.id, n.user_id, n.type, n.title, n.body, n.link
  ),
  eligible as (
    select c.* from claimed c
    left join public.notification_preferences p on p.user_id = c.user_id
    where coalesce(p.push_enabled, true)
      and not (
        p.quiet_start is not null and p.quiet_end is not null and (
          (p.quiet_start <= p.quiet_end and v_now_local >= p.quiet_start and v_now_local < p.quiet_end)
          or (p.quiet_start > p.quiet_end and (v_now_local >= p.quiet_start or v_now_local < p.quiet_end))
        )
      )
  )
  select s.id, s.endpoint, s.p256dh, s.auth, e.id, e.type, e.title, e.body, e.link
    from eligible e
    join public.push_subscriptions s on s.user_id = e.user_id;

  -- Les notifications trop anciennes ne sont jamais poussées : on les marque pour ne plus les relire.
  update public.notifications set pushed_at = now()
   where pushed_at is null and created_at <= now() - interval '1 hour';
end $$;
revoke all on function public.push_claim(text) from public, authenticated;
grant execute on function public.push_claim(text) to anon;

-- Abonnement expiré (404/410 du service push) → suppression.
create or replace function public.push_drop_subscription(p_secret text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.push_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where id = p_id;
end $$;
revoke all on function public.push_drop_subscription(text, uuid) from public, authenticated;
grant execute on function public.push_drop_subscription(text, uuid) to anon;

-- Appel asynchrone de la route d'envoi.
create or replace function public.push_kick()
returns void language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_dispatch_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-dispatch-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 5000
  );
end $$;
revoke all on function public.push_kick() from public, anon, authenticated;

create or replace function public.on_notification_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.push_kick();
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.on_notification_push() from public, anon, authenticated;

drop trigger if exists on_notification_push on public.notifications;
create trigger on_notification_push after insert on public.notifications
  for each statement execute function public.on_notification_push();

-- Filet de sécurité : chaque minute, seulement s'il reste quelque chose à pousser.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'mf-push-dispatch') then
    perform cron.unschedule('mf-push-dispatch');
  end if;
  perform cron.schedule('mf-push-dispatch', '* * * * *',
    $c$select public.push_kick() where exists (
         select 1 from public.notifications
          where pushed_at is null and created_at > now() - interval '1 hour')$c$);
end $$;

-- Un abonnement par appareil : l'endpoint est unique.
create unique index if not exists push_subscriptions_endpoint_key on public.push_subscriptions (endpoint);
