-- MY FAVORITE — correctifs de sécurité et de performance (revue du 2026-12-01).
-- Appliqué le 2026-12-01.
-- Idempotent : peut être rejoué sans effet de bord.
--
-- Sommaire (par sévérité)
--   [MOYEN]  1. Privilèges de table trop larges : anon possède ALL (dont TRUNCATE, qui
--               n'est pas soumis au RLS) sur toutes les tables ; authenticated possède
--               TRUNCATE / TRIGGER / REFERENCES. Non exploitable via PostgREST, mais aucune
--               défense en profondeur si une autre voie SQL s'ouvre.
--   [MOYEN]  2. moments_delete_members : chacun peut supprimer les moments de l'autre.
--               Restreint à l'auteur (décision produit à confirmer, voir commentaire).
--   [FAIBLE] 3. partner_id() renvoie l'UUID d'un membre à n'importe quel compte connecté
--               (non membre). Ajout d'une garde is_member().
--   [FAIBLE] 4. daily_challenge() / search_messages() restent exécutables par anon via le
--               rôle PUBLIC (la révocation de 0008 visait anon seulement).
--   [FAIBLE] 5. notifications.link accepte « //hote » (URL relative au protocole) : si un
--               lien de notification est un jour contrôlé par l'utilisateur, redirection
--               ouverte depuis le service worker. Contrainte renforcée.
--   [PERF]   6. 24 politiques réévaluent auth.uid() par ligne (lint auth_rls_initplan) :
--               recréées avec (select auth.uid()) / (select public.is_member()).
--   [PERF]   7. 19 clés étrangères sans index couvrant : index ajoutés.

-- ───────────────────────── 1. Privilèges de table ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'authorized_members','profiles','conversations','media_assets','messages',
    'message_reactions','conversation_reads','challenge_templates','challenges',
    'challenge_events','moments','surprises','notification_preferences',
    'push_subscriptions','notifications',
    'dice_questions','dice_sessions','dice_turns','dice_answers','experiences_catalog','experience_runs','experience_answers',
    'muse_keys','muse_conversations','muse_messages','muse_memories','muse_prefs','shared_analyses',
    'nicknames','about_sections','albums','album_moments','moment_favorites'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on table public.%I from anon', t);
      execute format('revoke truncate, trigger, references on table public.%I from authenticated', t);
    end if;
  end loop;
end $$;

-- authorized_members n'est lu que via des fonctions security definer / service role.
revoke all on table public.authorized_members from authenticated;

-- Tables futures créées par postgres dans public : rien pour anon par défaut.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, trigger, references on tables from authenticated;

-- ───────────────────────── 2. Suppression des moments ─────────────────────────
-- Avant : n'importe quel membre pouvait supprimer n'importe quel moment.
-- Si le produit veut une timeline réellement co-éditée, supprimer ce bloc.
drop policy if exists "moments_delete_members" on public.moments;
drop policy if exists "moments_delete_own" on public.moments;
create policy "moments_delete_own" on public.moments
  for delete to authenticated
  using ((select public.is_member()) and created_by = (select auth.uid()));

-- ───────────────────────── 3. partner_id() ─────────────────────────
create or replace function public.partner_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.user_id from public.authorized_members m
  where public.is_member()
    and m.user_id is not null and m.user_id <> auth.uid()
  limit 1;
$$;
revoke all on function public.partner_id() from public, anon;
grant execute on function public.partner_id() to authenticated;

-- ───────────────────────── 4. Fonctions exposées à PUBLIC ─────────────────────────
revoke all on function public.daily_challenge() from public, anon;
grant execute on function public.daily_challenge() to authenticated;
revoke all on function public.search_messages(text, int) from public, anon;
grant execute on function public.search_messages(text, int) to authenticated;
revoke all on function public.main_conversation_id() from public, anon;
grant execute on function public.main_conversation_id() to authenticated;

-- ───────────────────────── 5. Liens de notification ─────────────────────────
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'notifications_link_local') then
    alter table public.notifications
      add constraint notifications_link_local
      check (link is null or (left(link, 1) = '/' and left(link, 2) not in ('//', '/\')));
  end if;
end $$;

-- ───────────────────────── 6. Politiques : auth.uid() évalué une fois ─────────────────────────
-- Sémantique strictement identique, seule la forme change.

-- profiles
drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select public.is_member()))
  with check (id = (select auth.uid()));

-- media_assets
drop policy if exists "media_delete_own" on public.media_assets;
create policy "media_delete_own" on public.media_assets
  for delete to authenticated
  using ((select public.is_member()) and owner_id = (select auth.uid()));
drop policy if exists "media_insert_own" on public.media_assets;
create policy "media_insert_own" on public.media_assets
  for insert to authenticated
  with check ((select public.is_member()) and owner_id = (select auth.uid()));

-- messages
drop policy if exists "messages_insert_self" on public.messages;
create policy "messages_insert_self" on public.messages
  for insert to authenticated
  with check (
    (select public.is_member()) and sender_id = (select auth.uid())
    and (media_id is null or exists (
      select 1 from public.media_assets ma
      where ma.id = messages.media_id and ma.owner_id = (select auth.uid())))
  );
drop policy if exists "messages_update_own" on public.messages;
create policy "messages_update_own" on public.messages
  for update to authenticated
  using ((select public.is_member()) and sender_id = (select auth.uid()))
  with check (sender_id = (select auth.uid()));

-- message_reactions
drop policy if exists "reactions_delete_self" on public.message_reactions;
create policy "reactions_delete_self" on public.message_reactions
  for delete to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()));
drop policy if exists "reactions_insert_self" on public.message_reactions;
create policy "reactions_insert_self" on public.message_reactions
  for insert to authenticated
  with check ((select public.is_member()) and user_id = (select auth.uid()));
drop policy if exists "reactions_update_self" on public.message_reactions;
create policy "reactions_update_self" on public.message_reactions
  for update to authenticated
  using ((select public.is_member()) and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- moments
drop policy if exists "moments_insert_self" on public.moments;
create policy "moments_insert_self" on public.moments
  for insert to authenticated
  with check (
    (select public.is_member()) and created_by = (select auth.uid())
    and (media_id is null or exists (select 1 from public.media_assets ma where ma.id = moments.media_id))
  );
drop policy if exists "moments_update_own" on public.moments;
create policy "moments_update_own" on public.moments
  for update to authenticated
  using ((select public.is_member()) and created_by = (select auth.uid()))
  with check (created_by = (select auth.uid()));

-- challenge_events
drop policy if exists "challenge_events_delete_own_response" on public.challenge_events;
create policy "challenge_events_delete_own_response" on public.challenge_events
  for delete to authenticated
  using ((select public.is_member()) and actor_id = (select auth.uid())
         and type = 'response'::public.challenge_event_type);
drop policy if exists "challenge_events_insert_response" on public.challenge_events;
create policy "challenge_events_insert_response" on public.challenge_events
  for insert to authenticated
  with check (
    (select public.is_member()) and actor_id = (select auth.uid())
    and type = 'response'::public.challenge_event_type
    and (body is not null or media_id is not null)
    and (media_id is null or exists (
      select 1 from public.media_assets ma
      where ma.id = challenge_events.media_id and ma.owner_id = (select auth.uid())))
    and exists (
      select 1 from public.challenges c
      where c.id = challenge_events.challenge_id
        and c.status = any (array['accepted'::public.challenge_status, 'completed'::public.challenge_status]))
  );

-- surprises
drop policy if exists "surprises_delete" on public.surprises;
create policy "surprises_delete" on public.surprises
  for delete to authenticated
  using ((select public.is_member()) and (
    sender_id = (select auth.uid())
    or (recipient_id = (select auth.uid()) and cancelled_at is null and available_at <= now())
  ));
drop policy if exists "surprises_insert_self" on public.surprises;
create policy "surprises_insert_self" on public.surprises
  for insert to authenticated
  with check (
    (select public.is_member()) and sender_id = (select auth.uid())
    and recipient_id = (select public.partner_id())
    and available_at <= now() + interval '2 years'
    and (media_id is null or exists (
      select 1 from public.media_assets ma
      where ma.id = surprises.media_id and ma.owner_id = (select auth.uid())))
  );
drop policy if exists "surprises_select" on public.surprises;
create policy "surprises_select" on public.surprises
  for select to authenticated
  using ((select public.is_member()) and (
    sender_id = (select auth.uid())
    or (recipient_id = (select auth.uid()) and cancelled_at is null and available_at <= now())
  ));

-- notification_preferences
drop policy if exists "prefs_select_own" on public.notification_preferences;
create policy "prefs_select_own" on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()) and (select public.is_member()));
drop policy if exists "prefs_insert_own" on public.notification_preferences;
create policy "prefs_insert_own" on public.notification_preferences
  for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_member()));
drop policy if exists "prefs_update_own" on public.notification_preferences;
create policy "prefs_update_own" on public.notification_preferences
  for update to authenticated using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()));

-- push_subscriptions
drop policy if exists "push_select_own" on public.push_subscriptions;
create policy "push_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()) and (select public.is_member()));
drop policy if exists "push_insert_own" on public.push_subscriptions;
create policy "push_insert_own" on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()) and (select public.is_member()));
drop policy if exists "push_delete_own" on public.push_subscriptions;
create policy "push_delete_own" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()) and (select public.is_member()));

-- notifications
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()) and (select public.is_member()));
drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()));
drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated using (user_id = (select auth.uid()) and (select public.is_member()));

-- ───────────────────────── 7. Index des clés étrangères ─────────────────────────
create index if not exists challenge_events_actor_idx      on public.challenge_events (actor_id);
create index if not exists challenge_events_media_idx      on public.challenge_events (media_id);
create index if not exists challenges_assignee_idx         on public.challenges (assignee_id);
create index if not exists challenges_created_by_idx       on public.challenges (created_by);
create index if not exists challenges_message_idx          on public.challenges (message_id);
create index if not exists challenges_replaced_by_idx      on public.challenges (replaced_by);
create index if not exists challenges_template_idx         on public.challenges (template_id);
create index if not exists conversation_reads_user_idx     on public.conversation_reads (user_id);
create index if not exists message_reactions_user_idx      on public.message_reactions (user_id);
create index if not exists messages_media_idx              on public.messages (media_id);
create index if not exists messages_reply_to_idx           on public.messages (reply_to_id);
create index if not exists messages_sender_idx             on public.messages (sender_id);
create index if not exists moments_challenge_idx           on public.moments (challenge_id);
create index if not exists moments_created_by_idx          on public.moments (created_by);
create index if not exists moments_media_idx               on public.moments (media_id);
create index if not exists moments_source_message_idx      on public.moments (source_message_id);
create index if not exists push_subscriptions_user_idx     on public.push_subscriptions (user_id);
create index if not exists surprises_media_idx             on public.surprises (media_id);
create index if not exists surprises_sender_idx            on public.surprises (sender_id);
