-- Appels audio et vidéo entre les deux membres (WebRTC, pair à pair).
-- La signalisation passe par un canal Realtime privé « mf:call », réservé aux membres.
-- Le son et l'image ne passent jamais par Supabase.

-- 1. Canal privé de signalisation
drop policy if exists "mf_call_receive" on realtime.messages;
create policy "mf_call_receive" on realtime.messages
  for select to authenticated
  using (public.is_member() and realtime.topic() = 'mf:call');
drop policy if exists "mf_call_send" on realtime.messages;
create policy "mf_call_send" on realtime.messages
  for insert to authenticated
  with check (public.is_member() and realtime.topic() = 'mf:call');

-- 2. Nouveau type de notification : appel (sonne aussi app fermée, via le push)
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('challenge', 'challenge_done', 'surprise', 'moment', 'message', 'dice', 'nickname', 'encourage', 'call'));

-- 3. Prévenir l'autre qu'on l'appelle (une notification par minute au plus)
create or replace function public.ring_partner(p_video boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_to uuid := public.partner_id();
  v_name text;
begin
  if not public.is_member() or v_to is null then return; end if;
  if exists (
    select 1 from public.notifications n
    where n.user_id = v_to and n.type = 'call' and n.created_at > now() - interval '1 minute'
  ) then return; end if;
  select coalesce(nullif(split_part(trim(p.display_name), ' ', 1), ''), 'Ton favori') into v_name
  from public.profiles p where p.id = auth.uid();
  perform public.notify_user(
    v_to, 'call',
    coalesce(v_name, 'Ton favori') || ' t''appelle',
    case when p_video then 'Appel vidéo. Ouvre l''app pour répondre.' else 'Appel vocal. Ouvre l''app pour répondre.' end,
    '/chat'
  );
end $$;
revoke all on function public.ring_partner(boolean) from public, anon;
grant execute on function public.ring_partner(boolean) to authenticated;
