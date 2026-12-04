-- MY FAVORITE — tests RLS (une seule transaction, TOUJOURS annulée par ROLLBACK).
--
-- Exécution :  psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
-- (ou collé tel quel dans l'éditeur SQL Supabase). Rôle attendu : postgres.
-- Succès = aucune erreur. Un échec lève une exception « RLS FAIL: … » et la transaction est annulée.
--
-- Scénario : deux membres autorisés (A, B) et un compte connecté non autorisé (S).
-- Les tables des migrations à venir (dice, muse, surnoms, à propos) sont testées seulement si
-- elles existent (to_regclass).

begin;

-- ───────────── Données (en postgres : propriétaire des tables, RLS non appliqué) ─────────────
-- Vide la liste d'accès DANS la transaction (annulé à la fin) pour pouvoir créer les comptes de test.
delete from public.authorized_members;

insert into public.authorized_members (email) values
  ('rls-a@test.invalid'), ('rls-s@test.invalid');

insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-a000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-a@test.invalid', '{}', '{}', now(), now()),
  ('00000000-0000-4000-a000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-s@test.invalid', '{}', '{}', now(), now());

-- S perd son autorisation : compte existant mais non membre (cas « inconnu connecté »).
delete from public.authorized_members where email = 'rls-s@test.invalid';
insert into public.authorized_members (email) values ('rls-b@test.invalid');
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-4000-a000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
        'rls-b@test.invalid', '{}', '{}', now(), now());

do $$
begin
  if (select count(*) from public.authorized_members where user_id is not null) <> 2 then
    raise exception 'RLS FAIL: setup — les deux membres devraient être liés';
  end if;
  if not exists (select 1 from public.profiles where id = '00000000-0000-4000-a000-00000000000a') then
    raise exception 'RLS FAIL: setup — profil A non créé par le trigger';
  end if;
end $$;

-- Un e-mail non autorisé ne peut pas créer de compte.
do $$
begin
  begin
    insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-4000-a000-0000000000ff', '00000000-0000-0000-0000-000000000000', 'authenticated',
            'authenticated', 'intrus@test.invalid', '{}', '{}', now(), now());
    raise exception 'RLS FAIL: un e-mail non autorisé a pu créer un compte';
  exception when others then
    if sqlerrm like 'RLS FAIL:%' then raise; end if;
  end;
end $$;

-- Un troisième membre autorisé est refusé.
do $$
begin
  begin
    insert into public.authorized_members (email) values ('rls-c@test.invalid');
    raise exception 'RLS FAIL: un troisième membre autorisé a été accepté';
  exception when others then
    if sqlerrm like 'RLS FAIL:%' then raise; end if;
  end;
end $$;

insert into public.messages (id, client_id, sender_id, kind, body) values
  ('00000000-0000-4000-b000-000000000001', gen_random_uuid(), '00000000-0000-4000-a000-00000000000a', 'text', 'message de A');
insert into public.moments (id, created_by, kind, title) values
  ('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-00000000000a', 'text', 'moment de A');
insert into public.surprises (id, sender_id, recipient_id, title, body, available_at) values
  ('00000000-0000-4000-b000-000000000003', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b',
   'future', 'secret', now() + interval '3 days'),
  ('00000000-0000-4000-b000-000000000004', '00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b',
   'disponible', 'coucou', now() - interval '1 minute');

-- Données des tables futures (si présentes).
do $$
begin
  if to_regclass('public.dice_answers') is not null then
    execute $q$insert into public.dice_sessions (id, created_by, intention, level)
      values ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-00000000000a', 'curiosite', 'leger')$q$;
    execute $q$insert into public.dice_turns (id, session_id, question, source, created_by)
      values ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-c000-000000000001',
              'Question de test ?', 'library', '00000000-0000-4000-a000-00000000000a')$q$;
    execute $q$insert into public.dice_answers (turn_id, user_id, body, is_private)
      values ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-00000000000a', 'réponse privée de A', true)$q$;
  end if;
  if to_regclass('public.couple_dates') is not null then
    execute $q$insert into public.couple_dates (kind, title, on_date, created_by)
      values ('together', 'Notre début', '2023-02-14', '00000000-0000-4000-a000-00000000000a')$q$;
  end if;
  if to_regclass('public.muse_memories') is not null then
    execute $q$insert into public.muse_memories (user_id, ct, nonce)
      values ('00000000-0000-4000-a000-00000000000a', 'chiffre', 'nonce-de-test-1')$q$;
  end if;
  if to_regclass('public.nicknames') is not null then
    execute $q$insert into public.nicknames (proposer_id, receiver_id, label)
      values ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b', 'Soleil')$q$;
  end if;
  if to_regclass('public.about_sections') is not null then
    execute $q$insert into public.about_sections (subject_id, section, title, updated_by)
      values ('00000000-0000-4000-a000-00000000000a', 'portrait', 'Portrait', '00000000-0000-4000-a000-00000000000a')$q$;
  end if;
end $$;

-- ───────────── S : connecté mais non membre → ne voit rien ─────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-a000-000000000005","role":"authenticated"}', true);

do $$
declare n int; t text;
begin
  if public.is_member() then raise exception 'RLS FAIL: S est considéré comme membre'; end if;
  foreach t in array array['messages','moments','surprises','profiles','conversations','media_assets',
                           'challenges','challenge_templates','notifications',
                           'dice_answers','dice_sessions','muse_memories','nicknames','about_sections','couple_dates'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select count(*) from public.%I', t) into n;
      if n <> 0 then raise exception 'RLS FAIL: S lit % ligne(s) dans %', n, t; end if;
    end if;
  end loop;

  -- S ne peut pas écrire.
  begin
    insert into public.messages (client_id, sender_id, body)
      values (gen_random_uuid(), '00000000-0000-4000-a000-000000000005', 'intrusion');
    raise exception 'RLS FAIL: S a pu insérer un message';
  exception when others then
    if sqlerrm like 'RLS FAIL:%' then raise; end if;
  end;
  update public.messages set body = 'pirate' where id = '00000000-0000-4000-b000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS FAIL: S a modifié un message'; end if;
end $$;

reset role;

-- ───────────── B : partenaire ─────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}', true);

do $$
declare n int;
begin
  if not public.is_member() then raise exception 'RLS FAIL: B devrait être membre'; end if;

  -- Lecture partagée.
  select count(*) into n from public.messages where id = '00000000-0000-4000-b000-000000000001';
  if n <> 1 then raise exception 'RLS FAIL: B ne lit pas le message de A'; end if;
  select count(*) into n from public.moments where id = '00000000-0000-4000-b000-000000000002';
  if n <> 1 then raise exception 'RLS FAIL: B ne lit pas le moment de A'; end if;

  -- Surprise : invisible avant available_at, visible après.
  select count(*) into n from public.surprises where id = '00000000-0000-4000-b000-000000000003';
  if n <> 0 then raise exception 'RLS FAIL: B lit une surprise avant sa date'; end if;
  select count(*) into n from public.surprises where id = '00000000-0000-4000-b000-000000000004';
  if n <> 1 then raise exception 'RLS FAIL: B ne lit pas une surprise disponible'; end if;
  perform public.open_surprise('00000000-0000-4000-b000-000000000003');
  -- (open_surprise ne doit rien ouvrir : vérifié plus bas en postgres)

  -- B ne modifie pas le message de A.
  update public.messages set body = 'modifié par B' where id = '00000000-0000-4000-b000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS FAIL: B a modifié le message de A'; end if;

  -- B ne modifie pas le moment de A.
  update public.moments set title = 'modifié par B' where id = '00000000-0000-4000-b000-000000000002';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'RLS FAIL: B a modifié le moment de A'; end if;

  -- B ne peut pas envoyer un message au nom de A.
  begin
    insert into public.messages (client_id, sender_id, body)
      values (gen_random_uuid(), '00000000-0000-4000-a000-00000000000a', 'usurpation');
    raise exception 'RLS FAIL: B a envoyé un message au nom de A';
  exception when others then
    if sqlerrm like 'RLS FAIL:%' then raise; end if;
  end;

  -- B ne lit pas les notifications de A ni la liste d'accès.
  begin
    select count(*) into n from public.authorized_members;
    if n <> 0 then raise exception 'RLS FAIL: B lit authorized_members'; end if;
  exception when insufficient_privilege then null;
  end;

  -- Tables futures.
  if to_regclass('public.dice_answers') is not null then
    execute 'select count(*) from public.dice_answers where user_id = ''00000000-0000-4000-a000-00000000000a''' into n;
    if n <> 0 then raise exception 'RLS FAIL: B lit la réponse privée de A (dice_answers)'; end if;
  end if;
  if to_regclass('public.muse_memories') is not null then
    execute 'select count(*) from public.muse_memories' into n;
    if n <> 0 then raise exception 'RLS FAIL: B lit la mémoire Muse de A'; end if;
  end if;
  if to_regclass('public.couple_dates') is not null then
    execute 'select count(*) from public.couple_dates' into n;
    if n <> 1 then raise exception 'RLS FAIL: B ne voit pas « Nos dates »'; end if;
    execute 'update public.couple_dates set title = ''Notre tout début'', created_by = ''00000000-0000-4000-a000-00000000000b''';
    execute 'select count(*) from public.couple_dates where title = ''Notre tout début'' and created_by = ''00000000-0000-4000-a000-00000000000a''' into n;
    if n <> 1 then raise exception 'RLS FAIL: correction d''une date commune (titre modifiable, auteur figé)'; end if;
  end if;
  if to_regclass('public.nicknames') is not null then
    execute 'select count(*) from public.nicknames' into n;
    if n <> 1 then raise exception 'RLS FAIL: B ne voit pas le surnom proposé'; end if;
    execute 'update public.nicknames set label = ''pirate''';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'RLS FAIL: B modifie un surnom directement'; end if;
  end if;
  if to_regclass('public.about_sections') is not null then
    execute 'update public.about_sections set body = ''pirate''';
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'RLS FAIL: B modifie la section « À propos » de A'; end if;
  end if;
end $$;

reset role;

-- ───────────── A : auteur ─────────────
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  -- L'expéditeur voit sa surprise future.
  select count(*) into n from public.surprises where id = '00000000-0000-4000-b000-000000000003';
  if n <> 1 then raise exception 'RLS FAIL: A ne voit pas sa propre surprise programmée'; end if;

  -- A modifie son propre message.
  update public.messages set body = 'message de A (modifié)' where id = '00000000-0000-4000-b000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'RLS FAIL: A ne peut pas modifier son propre message'; end if;

  if to_regclass('public.muse_memories') is not null then
    execute 'select count(*) from public.muse_memories' into n;
    if n <> 1 then raise exception 'RLS FAIL: A ne lit pas sa mémoire Muse'; end if;
  end if;
  if to_regclass('public.dice_answers') is not null then
    execute 'select count(*) from public.dice_answers' into n;
    if n <> 1 then raise exception 'RLS FAIL: A ne lit pas sa propre réponse DICE'; end if;
  end if;
end $$;

reset role;

-- ───────────── Vérifications finales (postgres) ─────────────
do $$
begin
  if (select body from public.messages where id = '00000000-0000-4000-b000-000000000001') <> 'message de A (modifié)' then
    raise exception 'RLS FAIL: contenu du message de A inattendu';
  end if;
  if (select opened_at from public.surprises where id = '00000000-0000-4000-b000-000000000003') is not null then
    raise exception 'RLS FAIL: une surprise future a été ouverte';
  end if;
  if (select count(*) from public.notifications where user_id = '00000000-0000-4000-a000-00000000000b' and type = 'surprise') <> 1 then
    raise exception 'RLS FAIL: notification « surprise disponible » attendue pour B (et une seule)';
  end if;
  raise notice 'RLS OK — tous les tests sont passés (annulation en cours).';
end $$;

rollback;
