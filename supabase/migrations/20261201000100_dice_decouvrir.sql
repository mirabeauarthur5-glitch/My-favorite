-- MY FAVORITE — DICE (jeu de conversation à deux) et Découvrir (21 expériences).
-- Idempotent autant que possible. À relire puis appliquer par le lead.

-- ===========================================================================
-- DICE
-- ===========================================================================

-- Bibliothèque de questions -------------------------------------------------
create table if not exists public.dice_questions (
  id uuid primary key default gen_random_uuid(),
  intention text not null check (intention in ('curiosite','complicite','souvenirs','reves','humour','audace_douce')),
  level text not null check (level in ('leger','complicite','audace','profond')),
  body text not null unique check (char_length(body) between 12 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists dice_questions_pick_idx on public.dice_questions (intention, level) where active;

-- Parties ---------------------------------------------------------------------
create table if not exists public.dice_sessions (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  intention text not null check (intention in ('curiosite','complicite','souvenirs','reves','humour','audace_douce','surprise')),
  level text not null check (level in ('leger','complicite','audace','profond')),
  status text not null default 'open' check (status in ('open','ended')),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check ((status = 'ended') = (ended_at is not null))
);
create index if not exists dice_sessions_created_idx on public.dice_sessions (created_at desc);
-- Une seule partie ouverte à la fois pour le couple.
create unique index if not exists dice_sessions_one_open on public.dice_sessions ((true)) where status = 'open';

-- Tours (une question tirée = un tour) ---------------------------------------
create table if not exists public.dice_turns (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.dice_sessions(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 300),
  source text not null check (source in ('library','gemini')),
  question_id uuid references public.dice_questions(id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  answers_count int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists dice_turns_session_idx on public.dice_turns (session_id, created_at);

-- Réponses ----------------------------------------------------------------------
create table if not exists public.dice_answers (
  id uuid primary key default gen_random_uuid(),
  turn_id uuid not null references public.dice_turns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text,
  is_private boolean not null default false,
  skipped boolean not null default false,
  created_at timestamptz not null default now(),
  unique (turn_id, user_id),
  check (
    (skipped and body is null)
    or (not skipped and body is not null and char_length(trim(body)) between 1 and 500)
  )
);
create index if not exists dice_answers_turn_idx on public.dice_answers (turn_id);

alter table public.dice_questions enable row level security;
alter table public.dice_sessions enable row level security;
alter table public.dice_turns enable row level security;
alter table public.dice_answers enable row level security;

-- Helper : l'utilisateur courant a-t-il répondu (sans passer) à ce tour ?
create or replace function public.dice_has_answered(p_turn uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dice_answers a
    where a.turn_id = p_turn and a.user_id = auth.uid() and not a.skipped
  );
$$;
revoke all on function public.dice_has_answered(uuid) from public;
grant execute on function public.dice_has_answered(uuid) to authenticated;

-- Helper : la partie de ce tour est-elle ouverte ?
create or replace function public.dice_turn_open(p_turn uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dice_turns t join public.dice_sessions s on s.id = t.session_id
    where t.id = p_turn and s.status = 'open'
  );
$$;
revoke all on function public.dice_turn_open(uuid) from public;
grant execute on function public.dice_turn_open(uuid) to authenticated;

-- dice_questions : lecture par les membres.
drop policy if exists dice_questions_select_members on public.dice_questions;
create policy dice_questions_select_members on public.dice_questions
  for select to authenticated using ((select public.is_member()));

-- dice_sessions : lecture et clôture par les membres, création pour soi.
drop policy if exists dice_sessions_select_members on public.dice_sessions;
create policy dice_sessions_select_members on public.dice_sessions
  for select to authenticated using ((select public.is_member()));

drop policy if exists dice_sessions_insert_self on public.dice_sessions;
create policy dice_sessions_insert_self on public.dice_sessions
  for insert to authenticated
  with check ((select public.is_member()) and created_by = (select auth.uid()) and status = 'open');

drop policy if exists dice_sessions_update_members on public.dice_sessions;
create policy dice_sessions_update_members on public.dice_sessions
  for update to authenticated
  using ((select public.is_member()))
  with check ((select public.is_member()));

-- Seule la clôture est permise en mise à jour (on ne rouvre pas, on ne change pas l'intention).
create or replace function public.dice_sessions_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.created_by <> old.created_by or new.intention <> old.intention or new.level <> old.level
     or new.created_at <> old.created_at or (old.status = 'ended' and new.status <> 'ended') then
    raise exception 'dice_session_immutable';
  end if;
  if new.status = 'ended' and old.status = 'open' then
    new.ended_at := coalesce(new.ended_at, now());
  end if;
  return new;
end $$;
drop trigger if exists dice_sessions_guard on public.dice_sessions;
create trigger dice_sessions_guard before update on public.dice_sessions
  for each row execute function public.dice_sessions_guard();

-- dice_turns : lecture par les membres, ajout dans une partie ouverte.
drop policy if exists dice_turns_select_members on public.dice_turns;
create policy dice_turns_select_members on public.dice_turns
  for select to authenticated using ((select public.is_member()));

drop policy if exists dice_turns_insert_self on public.dice_turns;
create policy dice_turns_insert_self on public.dice_turns
  for insert to authenticated
  with check (
    (select public.is_member())
    and created_by = (select auth.uid())
    and answers_count = 0
    and exists (select 1 from public.dice_sessions s where s.id = session_id and s.status = 'open')
  );

-- dice_answers : l'auteur lit toujours sa réponse ; l'autre seulement si elle n'est pas
-- privée ET s'il a lui-même répondu à ce tour.
drop policy if exists dice_answers_select on public.dice_answers;
create policy dice_answers_select on public.dice_answers
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or ((select public.is_member()) and not is_private and public.dice_has_answered(turn_id))
  );

drop policy if exists dice_answers_insert_self on public.dice_answers;
create policy dice_answers_insert_self on public.dice_answers
  for insert to authenticated
  with check ((select public.is_member()) and user_id = (select auth.uid()) and public.dice_turn_open(turn_id));

drop policy if exists dice_answers_update_self on public.dice_answers;
create policy dice_answers_update_self on public.dice_answers
  for update to authenticated
  using (user_id = (select auth.uid()) and public.dice_turn_open(turn_id))
  with check (user_id = (select auth.uid()));

-- Compteur de réponses sur le tour : seul signal partagé quand l'autre répond en privé.
create or replace function public.dice_answers_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_turn uuid := coalesce(new.turn_id, old.turn_id);
begin
  update public.dice_turns t
    set answers_count = (select count(*) from public.dice_answers a where a.turn_id = v_turn)
    where t.id = v_turn;
  return null;
end $$;
drop trigger if exists dice_answers_count on public.dice_answers;
create trigger dice_answers_count after insert or update or delete on public.dice_answers
  for each row execute function public.dice_answers_count();

-- Notification douce à l'autre quand une partie commence.
create or replace function public.dice_session_notify()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_partner uuid := public.partner_id();
begin
  if v_partner is not null then
    begin
      perform public.notify_user(v_partner, 'dice', 'Les dés sont lancés.',
        'Une partie de DICE vous attend, quand tu veux.', '/dice/' || new.id::text);
    exception when others then null;
    end;
  end if;
  return null;
end $$;
drop trigger if exists dice_session_notify on public.dice_sessions;
create trigger dice_session_notify after insert on public.dice_sessions
  for each row execute function public.dice_session_notify();

-- ===========================================================================
-- Découvrir
-- ===========================================================================
create table if not exists public.experiences_catalog (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null,
  prompt text not null,
  duration_minutes int not null check (duration_minutes between 1 and 240),
  category text not null check (category in ('coeur','jeu','souvenir')),
  response_type text not null check (response_type in ('text','audio','photo','any')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.experience_runs (
  id uuid primary key default gen_random_uuid(),
  experience_id uuid not null references public.experiences_catalog(id) on delete cascade,
  started_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reveal_after_both boolean not null default true,
  status text not null default 'open' check (status in ('open','done')),
  answers_count int not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists experience_runs_exp_idx on public.experience_runs (experience_id, created_at desc);
-- Une seule séance ouverte par expérience.
create unique index if not exists experience_runs_one_open on public.experience_runs (experience_id) where status = 'open';

create table if not exists public.experience_answers (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.experience_runs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text check (body is null or char_length(body) <= 2000),
  media_id uuid references public.media_assets(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (run_id, user_id),
  check (coalesce(char_length(trim(body)), 0) > 0 or media_id is not null)
);
create index if not exists experience_answers_run_idx on public.experience_answers (run_id);

alter table public.experiences_catalog enable row level security;
alter table public.experience_runs enable row level security;
alter table public.experience_answers enable row level security;

-- Helper : la réponse de l'autre est-elle visible pour l'utilisateur courant ?
create or replace function public.experience_answer_visible(p_run uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member() and exists (
    select 1 from public.experience_runs r
    where r.id = p_run
      and (
        not r.reveal_after_both
        or exists (select 1 from public.experience_answers a where a.run_id = r.id and a.user_id = auth.uid())
      )
  );
$$;
revoke all on function public.experience_answer_visible(uuid) from public;
grant execute on function public.experience_answer_visible(uuid) to authenticated;

drop policy if exists experiences_catalog_select_members on public.experiences_catalog;
create policy experiences_catalog_select_members on public.experiences_catalog
  for select to authenticated using ((select public.is_member()));

drop policy if exists experience_runs_select_members on public.experience_runs;
create policy experience_runs_select_members on public.experience_runs
  for select to authenticated using ((select public.is_member()));

drop policy if exists experience_runs_insert_self on public.experience_runs;
create policy experience_runs_insert_self on public.experience_runs
  for insert to authenticated
  with check ((select public.is_member()) and started_by = (select auth.uid()) and status = 'open' and answers_count = 0);

drop policy if exists experience_answers_select on public.experience_answers;
create policy experience_answers_select on public.experience_answers
  for select to authenticated
  using (user_id = (select auth.uid()) or public.experience_answer_visible(run_id));

drop policy if exists experience_answers_insert_self on public.experience_answers;
create policy experience_answers_insert_self on public.experience_answers
  for insert to authenticated
  with check (
    (select public.is_member())
    and user_id = (select auth.uid())
    and exists (select 1 from public.experience_runs r where r.id = run_id and r.status = 'open')
    and (media_id is null or exists (select 1 from public.media_assets m where m.id = media_id and m.owner_id = (select auth.uid())))
  );

-- Compteur + clôture automatique quand les deux ont répondu.
create or replace function public.experience_answers_after()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_count int;
begin
  select count(distinct user_id) into v_count from public.experience_answers where run_id = new.run_id;
  update public.experience_runs
    set answers_count = v_count,
        status = case when v_count >= 2 then 'done' else status end,
        completed_at = case when v_count >= 2 then coalesce(completed_at, now()) else completed_at end
    where id = new.run_id;
  return null;
end $$;
drop trigger if exists experience_answers_after on public.experience_answers;
create trigger experience_answers_after after insert on public.experience_answers
  for each row execute function public.experience_answers_after();

-- ===========================================================================
-- Realtime
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['dice_sessions','dice_turns','dice_answers','experience_runs','experience_answers'] loop
    if not exists (
      select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ===========================================================================
-- Données : 72 questions originales
-- ===========================================================================
insert into public.dice_questions (intention, level, body) values
  -- Curiosité
  ('curiosite','leger','Quelle petite chose de ta journée t''a fait sourire sans que personne ne le remarque ?'),
  ('curiosite','leger','Si tu pouvais maîtriser un savoir-faire en une seule nuit, lequel choisirais-tu ?'),
  ('curiosite','leger','Quel plat pourrais-tu manger toute une semaine sans jamais t''en lasser ?'),
  ('curiosite','complicite','Qu''est-ce que tu aimerais que je te demande plus souvent ?'),
  ('curiosite','complicite','Quel détail chez moi as-tu remarqué très tôt, sans jamais m''en parler ?'),
  ('curiosite','complicite','À quel moment de la journée te sens-tu le plus toi-même ?'),
  ('curiosite','audace','Quelle opinion défends-tu en silence sans oser la dire à voix haute ?'),
  ('curiosite','audace','Qu''est-ce que tu n''as encore jamais osé me demander ?'),
  ('curiosite','audace','Quelle facette de toi aimerais-tu que je découvre davantage ?'),
  ('curiosite','profond','Quelle idée sur toi-même as-tu changée ces dernières années ?'),
  ('curiosite','profond','Qu''est-ce qui te donne le sentiment d''être vraiment compris·e ?'),
  ('curiosite','profond','Quelle peur aimerais-tu apprivoiser, tout doucement ?'),
  -- Complicité
  ('complicite','leger','Quelle chanson te fait immédiatement penser à nous ?'),
  ('complicite','leger','Quel est notre petit rituel préféré, celui qu''on ne nomme jamais ?'),
  ('complicite','leger','Si on formait une équipe pour un jeu télévisé, lequel choisirais-tu ?'),
  ('complicite','complicite','Quel geste de ma part te fait te sentir en sécurité ?'),
  ('complicite','complicite','Qu''est-ce qu''on fait mieux à deux que chacun de son côté ?'),
  ('complicite','complicite','Quel mot doux aimerais-tu entendre plus souvent ?'),
  ('complicite','audace','Qu''aimerais-tu qu''on ose essayer ensemble cette année ?'),
  ('complicite','audace','Quelle habitude à nous deux aimerais-tu réinventer ?'),
  ('complicite','audace','Quand as-tu eu envie de me dire quelque chose de tendre sans le faire ?'),
  ('complicite','profond','À quel moment t''es-tu senti·e le plus proche de moi ?'),
  ('complicite','profond','Comment sais-tu, sans un mot, que je pense à toi ?'),
  ('complicite','profond','Qu''est-ce que notre relation t''a appris sur toi ?'),
  -- Souvenirs
  ('souvenirs','leger','Quel est ton souvenir de vacances le plus doux, avec ou sans moi ?'),
  ('souvenirs','leger','Quel objet de ton enfance aimerais-tu retrouver demain matin ?'),
  ('souvenirs','leger','Quel repas partagé te revient encore en mémoire ?'),
  ('souvenirs','complicite','Quel est ton souvenir préféré de nos premières semaines ?'),
  ('souvenirs','complicite','Quel moment banal avec moi est devenu précieux pour toi ?'),
  ('souvenirs','complicite','Quelle photo de nous aimerais-tu encadrer, et pourquoi ?'),
  ('souvenirs','audace','Quel souvenir de nous te fait encore un peu rougir ?'),
  ('souvenirs','audace','À quel moment as-tu eu le plus envie de me retenir ?'),
  ('souvenirs','audace','Quel moment de notre histoire rejouerais-tu à l''identique ?'),
  ('souvenirs','profond','Quel souvenir t''a façonné·e plus que tu ne l''imaginais ?'),
  ('souvenirs','profond','Quelle personne de ton passé aimerais-tu remercier aujourd''hui ?'),
  ('souvenirs','profond','Quel moment difficile nous a finalement rapprochés ?'),
  -- Rêves
  ('reves','leger','Si on partait demain, sans aucune contrainte, où irait-on ?'),
  ('reves','leger','À quoi ressemblerait notre dimanche idéal, du réveil au coucher ?'),
  ('reves','leger','Quelle maison imaginerais-tu pour nous, pièce par pièce ?'),
  ('reves','complicite','Quel projet aimerais-tu qu''on construise ensemble ?'),
  ('reves','complicite','Quelle tradition aimerais-tu qu''on invente rien qu''à nous ?'),
  ('reves','complicite','Quel voyage rêves-tu de faire avec moi un jour ?'),
  ('reves','audace','Quel rêve un peu fou n''as-tu encore confié à personne ?'),
  ('reves','audace','Si tu changeais complètement de vie pendant un an, que ferais-tu ?'),
  ('reves','audace','Quelle aventure aimerais-tu qu''on vive, même si elle t''intimide un peu ?'),
  ('reves','profond','Comment imagines-tu notre vie dans dix ans ?'),
  ('reves','profond','Qu''est-ce qui rendrait ta vie vraiment belle, selon toi ?'),
  ('reves','profond','Quelle trace aimerais-tu laisser autour de toi ?'),
  -- Humour
  ('humour','leger','Quel animal serais-je, et pourquoi exactement celui-là ?'),
  ('humour','leger','Quel serait le titre du film de notre histoire ?'),
  ('humour','leger','Quel super-pouvoir parfaitement inutile aimerais-tu avoir ?'),
  ('humour','complicite','Quelle est ma manie la plus attendrissante ?'),
  ('humour','complicite','Quel fou rire à deux te fait encore sourire aujourd''hui ?'),
  ('humour','complicite','Si on avait une chanson de couple un peu ridicule, laquelle serait-ce ?'),
  ('humour','audace','Quelle est la chose la plus maladroite que tu aies faite pour me plaire ?'),
  ('humour','audace','Quelle imitation de moi pourrais-tu faire, là, maintenant ?'),
  ('humour','audace','Quel surnom secret m''as-tu déjà donné dans ta tête ?'),
  ('humour','profond','Qu''est-ce qui te fait rire même dans les moments difficiles ?'),
  ('humour','profond','Quand est-ce que l''humour nous a évité une dispute ?'),
  ('humour','profond','Quelle légèreté aimerais-tu garder toute ta vie ?'),
  -- Audace douce
  ('audace_douce','leger','Quel compliment aimerais-tu recevoir aujourd''hui ?'),
  ('audace_douce','leger','Quelle tenue que je porte préfères-tu, et pourquoi ?'),
  ('audace_douce','leger','À quel moment de la journée as-tu le plus envie d''un câlin ?'),
  ('audace_douce','complicite','Quel geste tendre aimerais-tu que je fasse plus souvent ?'),
  ('audace_douce','complicite','Quel regard de ma part te fait fondre ?'),
  ('audace_douce','complicite','Qu''est-ce qui te donne envie de te blottir contre moi ?'),
  ('audace_douce','audace','Quel rendez-vous surprise aimerais-tu que j''organise pour toi ?'),
  ('audace_douce','audace','Qu''est-ce qui me rend irrésistible à tes yeux ?'),
  ('audace_douce','audace','Quel baiser de notre histoire te reste en mémoire ?'),
  ('audace_douce','profond','Qu''est-ce qui te fait te sentir à la fois désiré·e et aimé·e ?'),
  ('audace_douce','profond','Comment aimes-tu qu''on prenne soin de toi quand tu es fatigué·e ?'),
  ('audace_douce','profond','Qu''aimerais-tu oser me dire, en toute confiance ?')
on conflict (body) do nothing;

-- ===========================================================================
-- Données : 21 expériences originales
-- ===========================================================================
insert into public.experiences_catalog (slug, title, description, prompt, duration_minutes, category, response_type, sort) values
  ('lettre-trois-lignes','La lettre de trois lignes','Écrivez-vous trois lignes, pas une de plus, pour dire ce qui compte aujourd''hui.','Écris-moi trois lignes sur ce que tu ressens pour moi en ce moment.',10,'coeur','text',1),
  ('trois-mercis','Trois mercis','Chacun note trois petites choses de la semaine pour lesquelles il dit merci à l''autre.','Trois mercis pour cette semaine :',10,'coeur','text',2),
  ('voix-du-soir','Une voix pour le soir','Enregistrez un message court, à écouter juste avant de dormir.','Laisse-moi un message vocal doux pour ce soir.',5,'coeur','audio',3),
  ('portrait-tendre','Le portrait tendre','Décrivez l''autre comme le ferait un·e ami·e bienveillant·e.','Décris-moi en quelques phrases, avec bienveillance.',15,'coeur','text',4),
  ('ce-qui-rassure','Ce qui me rassure','Partagez ce qui vous apaise quand le monde va trop vite.','Qu''est-ce qui te rassure quand tout va trop vite ?',10,'coeur','any',5),
  ('promesse-legere','Une promesse légère','Une petite promesse réaliste pour le mois à venir, sans pression.','Quelle petite promesse peux-tu me faire pour ce mois-ci ?',5,'coeur','text',6),
  ('ici-et-maintenant','Ici et maintenant','Une photo de ce que vous voyez à cet instant, accompagnée d''un mot.','Envoie une photo de ce que tu vois maintenant, et dis-moi pourquoi tu penses à moi.',5,'coeur','photo',7),
  ('deux-verites','Deux vérités, une invention','Trois affirmations sur vous : l''autre devine laquelle est inventée.','Écris deux vérités et une invention sur toi.',10,'jeu','text',8),
  ('dessin-aveugle','Le dessin à l''aveugle','Dessinez l''autre sans regarder la feuille, puis photographiez le chef-d''œuvre.','Dessine-moi sans regarder ta feuille, puis envoie la photo.',10,'jeu','photo',9),
  ('playlist-a-deux','La playlist à deux','Trois chansons chacun pour raconter votre humeur du moment.','Trois chansons qui racontent ton humeur du moment :',15,'jeu','text',10),
  ('menu-imaginaire','Le menu imaginaire','Composez le dîner idéal de l''autre, de l''entrée au dessert.','Compose mon menu idéal, de l''entrée au dessert.',10,'jeu','text',11),
  ('objet-mystere','L''objet mystère','Photographiez un objet de très près : l''autre devine ce que c''est.','Photographie un objet de très près et laisse-moi deviner.',5,'jeu','photo',12),
  ('histoire-quatre-mains','L''histoire à quatre mains','Chacun écrit le début d''une histoire dont l''autre est le personnage principal.','Écris le début d''une histoire dont je suis le personnage principal.',15,'jeu','text',13),
  ('le-bruitage','Le bruitage','Enregistrez un son de votre quotidien : l''autre devine d''où il vient.','Enregistre un son de ton quotidien, je devine.',5,'jeu','audio',14),
  ('premiere-rencontre','Notre première rencontre','Racontez chacun votre version de votre première rencontre.','Raconte ta version de notre première rencontre.',15,'souvenir','text',15),
  ('photo-retrouvee','La photo retrouvée','Retrouvez une photo de vous deux et racontez ce qui se passait juste avant.','Partage une photo de nous et raconte ce qui s''est passé juste avant.',10,'souvenir','photo',16),
  ('notre-lieu','Notre lieu','Choisissez un lieu qui compte pour vous deux et dites pourquoi.','Quel lieu compte pour nous, et pourquoi ?',10,'souvenir','any',17),
  ('une-odeur','Une odeur, un souvenir','Une odeur qui vous ramène à un moment partagé.','Quelle odeur te ramène à un moment avec moi ?',5,'souvenir','text',18),
  ('le-fou-rire','Le fou rire','Racontez votre fou rire commun préféré, avec tous les détails.','Raconte notre plus beau fou rire.',10,'souvenir','any',19),
  ('capsule-temporelle','La capsule temporelle','Écrivez un mot à relire ensemble dans un an.','Écris un mot à relire ensemble dans un an.',15,'souvenir','text',20),
  ('chanson-souvenir','La chanson souvenir','Une chanson liée à un moment de votre histoire, et ce moment raconté.','Quelle chanson est liée à un moment de notre histoire ?',5,'souvenir','text',21)
on conflict (slug) do nothing;
