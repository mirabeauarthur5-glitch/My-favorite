create type public.challenge_category as enum
  ('complicite','creativite','decouverte','audace_douce','photo','audio','improvisation');
create type public.challenge_response_type as enum ('text','photo','audio','any');
create type public.challenge_status as enum
  ('proposed','accepted','postponed','declined','replaced','completed');
create type public.challenge_event_type as enum
  ('proposed','accepted','postponed','declined','replaced','completed','validated','response','reopened');

create table public.challenge_templates (
  id                uuid primary key default gen_random_uuid(),
  category          public.challenge_category not null,
  prompt            text not null check (char_length(prompt) between 5 and 400),
  response_type     public.challenge_response_type not null default 'any',
  duration_seconds  integer check (duration_seconds is null or duration_seconds between 5 and 604800),
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);
alter table public.challenge_templates enable row level security;
create policy "templates_select_members" on public.challenge_templates
  for select to authenticated using (public.is_member());

create table public.challenges (
  id                uuid primary key default gen_random_uuid(),
  template_id       uuid references public.challenge_templates (id) on delete set null,
  category          public.challenge_category not null,
  prompt            text not null check (char_length(prompt) between 5 and 400),
  response_type     public.challenge_response_type not null default 'any',
  duration_seconds  integer check (duration_seconds is null or duration_seconds between 5 and 604800),
  created_by        uuid not null references auth.users (id) on delete cascade,
  assignee_id       uuid not null references auth.users (id) on delete cascade,
  status            public.challenge_status not null default 'proposed',
  postponed_until   timestamptz,
  accepted_at       timestamptz,
  completed_at      timestamptz,
  validated_at      timestamptz,
  replaced_by       uuid references public.challenges (id) on delete set null,
  message_id        uuid references public.messages (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index challenges_created_idx on public.challenges (created_at desc);
alter table public.challenges enable row level security;
create policy "challenges_select_members" on public.challenges
  for select to authenticated using (public.is_member());

create trigger challenges_touch before update on public.challenges
  for each row execute function public.touch_updated_at();

create table public.challenge_events (
  id            uuid primary key default gen_random_uuid(),
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  actor_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type          public.challenge_event_type not null,
  body          text check (body is null or char_length(body) <= 2000),
  media_id      uuid references public.media_assets (id) on delete set null,
  created_at    timestamptz not null default now()
);
create index challenge_events_challenge_idx on public.challenge_events (challenge_id, created_at);
alter table public.challenge_events enable row level security;
create policy "challenge_events_select_members" on public.challenge_events
  for select to authenticated using (public.is_member());
create policy "challenge_events_insert_response" on public.challenge_events
  for insert to authenticated
  with check (
    public.is_member()
    and actor_id = auth.uid()
    and type = 'response'
    and (body is not null or media_id is not null)
    and (media_id is null or exists (
      select 1 from public.media_assets ma where ma.id = media_id and ma.owner_id = auth.uid()))
    and exists (select 1 from public.challenges c
                where c.id = challenge_id and c.status in ('accepted','completed'))
  );
create policy "challenge_events_delete_own_response" on public.challenge_events
  for delete to authenticated
  using (public.is_member() and actor_id = auth.uid() and type = 'response');

create or replace function public.launch_challenge(
  p_template_id uuid default null,
  p_prompt text default null,
  p_category public.challenge_category default null,
  p_response_type public.challenge_response_type default 'any',
  p_duration_seconds integer default null,
  p_client_id uuid default gen_random_uuid()
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_tpl public.challenge_templates;
  v_partner uuid := public.partner_id();
  v_id uuid;
  v_msg uuid;
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  if v_partner is null then raise exception 'Le second membre n''a pas encore rejoint MY FAVORITE'; end if;

  if p_template_id is not null then
    select * into v_tpl from public.challenge_templates where id = p_template_id and is_active;
    if not found then raise exception 'Défi introuvable'; end if;
    insert into public.challenges (template_id, category, prompt, response_type, duration_seconds, created_by, assignee_id)
    values (v_tpl.id, v_tpl.category, v_tpl.prompt, v_tpl.response_type, v_tpl.duration_seconds, auth.uid(), v_partner)
    returning id into v_id;
  else
    if p_prompt is null or char_length(trim(p_prompt)) < 5 then raise exception 'Défi trop court'; end if;
    insert into public.challenges (category, prompt, response_type, duration_seconds, created_by, assignee_id)
    values (coalesce(p_category, 'complicite'), trim(p_prompt), coalesce(p_response_type, 'any'),
            p_duration_seconds, auth.uid(), v_partner)
    returning id into v_id;
  end if;

  insert into public.challenge_events (challenge_id, actor_id, type) values (v_id, auth.uid(), 'proposed');

  insert into public.messages (client_id, sender_id, kind, metadata)
  values (p_client_id, auth.uid(), 'challenge', jsonb_build_object('challenge_id', v_id))
  returning id into v_msg;

  update public.challenges set message_id = v_msg where id = v_id;
  return v_id;
end $$;
revoke all on function public.launch_challenge(uuid, text, public.challenge_category, public.challenge_response_type, integer, uuid) from public;
grant execute on function public.launch_challenge(uuid, text, public.challenge_category, public.challenge_response_type, integer, uuid) to authenticated;

create or replace function public.challenge_action(
  p_challenge_id uuid, p_action text, p_until timestamptz default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.challenges;
  v_new uuid;
  v_tpl uuid;
begin
  if not public.is_member() then raise exception 'Accès refusé'; end if;
  select * into c from public.challenges where id = p_challenge_id for update;
  if not found then raise exception 'Défi introuvable'; end if;

  if p_action = 'validate' then
    if c.created_by <> auth.uid() then raise exception 'Seule la personne qui a lancé le défi peut le valider'; end if;
    if c.status <> 'completed' or c.validated_at is not null then raise exception 'Défi non validable'; end if;
    update public.challenges set validated_at = now() where id = c.id;
    insert into public.challenge_events (challenge_id, actor_id, type) values (c.id, auth.uid(), 'validated');
    return c.id;
  end if;

  if c.assignee_id <> auth.uid() then raise exception 'Ce défi ne t''est pas destiné'; end if;

  case p_action
    when 'accept' then
      if c.status not in ('proposed','postponed') then raise exception 'Action impossible'; end if;
      update public.challenges set status = 'accepted', accepted_at = now(), postponed_until = null where id = c.id;
    when 'decline' then
      if c.status not in ('proposed','postponed','accepted') then raise exception 'Action impossible'; end if;
      update public.challenges set status = 'declined' where id = c.id;
    when 'postpone' then
      if c.status not in ('proposed','accepted') then raise exception 'Action impossible'; end if;
      update public.challenges set status = 'postponed',
        postponed_until = coalesce(p_until, now() + interval '1 day') where id = c.id;
    when 'reopen' then
      if c.status not in ('postponed','declined') then raise exception 'Action impossible'; end if;
      update public.challenges set status = 'proposed', postponed_until = null where id = c.id;
    when 'complete' then
      if c.status <> 'accepted' then raise exception 'Accepte le défi avant de le terminer'; end if;
      update public.challenges set status = 'completed', completed_at = now() where id = c.id;
    when 'replace' then
      if c.status not in ('proposed','postponed') then raise exception 'Action impossible'; end if;
      select id into v_tpl from public.challenge_templates
        where is_active and category = c.category and id is distinct from c.template_id
        order by random() limit 1;
      if v_tpl is null then
        select id into v_tpl from public.challenge_templates
          where is_active and id is distinct from c.template_id order by random() limit 1;
      end if;
      insert into public.challenges (template_id, category, prompt, response_type, duration_seconds, created_by, assignee_id, message_id)
        select t.id, t.category, t.prompt, t.response_type, t.duration_seconds, c.created_by, c.assignee_id, c.message_id
        from public.challenge_templates t where t.id = v_tpl
        returning id into v_new;
      update public.challenges set status = 'replaced', replaced_by = v_new where id = c.id;
      insert into public.challenge_events (challenge_id, actor_id, type) values (v_new, auth.uid(), 'proposed');
      if c.message_id is not null then
        update public.messages set metadata = jsonb_build_object('challenge_id', v_new)
          where id = c.message_id;
      end if;
    else
      raise exception 'Action inconnue';
  end case;

  insert into public.challenge_events (challenge_id, actor_id, type)
    values (c.id, auth.uid(), (case p_action
      when 'accept' then 'accepted' when 'decline' then 'declined' when 'postpone' then 'postponed'
      when 'reopen' then 'reopened' when 'complete' then 'completed' else 'replaced' end)::public.challenge_event_type);
  return coalesce(v_new, c.id);
end $$;
revoke all on function public.challenge_action(uuid, text, timestamptz) from public;
grant execute on function public.challenge_action(uuid, text, timestamptz) to authenticated;

create or replace function public.daily_challenge()
returns setof public.challenge_templates
language sql stable security invoker set search_path = '' as $$
  select * from public.challenge_templates
  where is_active
  order by md5(id::text || (now() at time zone 'Africa/Brazzaville')::date::text)
  limit 1;
$$;
grant execute on function public.daily_challenge() to authenticated;

insert into public.challenge_templates (category, prompt, response_type, duration_seconds) values
  ('audio','Envoie un audio de 15 secondes dans lequel tu racontes quelque chose sans donner le contexte.','audio',15),
  ('photo','Prends une photo de quelque chose qui t''a fait sourire aujourd''hui.','photo',null),
  ('complicite','Devine ce que je pense en posant trois questions.','text',null),
  ('creativite','Écris une phrase qui pourrait commencer une histoire.','text',null),
  ('decouverte','Fais-moi découvrir une chanson sans me donner son nom.','any',null),
  ('complicite','Raconte un souvenir que tu trouves drôle.','any',null),
  ('creativite','Décris ton endroit idéal en cinq mots.','text',null),
  ('audio','Fais une imitation audio. À moi de deviner qui c''est.','audio',30),
  ('photo','Choisis une photo de ton quotidien que tu n''aurais normalement pas partagée.','photo',null),
  ('improvisation','Invente le slogan d''un produit qui n''existe pas encore.','text',null),
  ('improvisation','Raconte ta journée comme si c''était la bande-annonce d''un film.','audio',45),
  ('decouverte','Partage un mot, une expression ou un proverbe que tu adores et explique pourquoi.','any',null),
  ('decouverte','Quelle est une petite chose que tu aimerais apprendre cette année ?','text',null),
  ('complicite','Cite trois choses que tu as remarquées chez moi et que les autres ne voient pas forcément.','text',null),
  ('complicite','Si on avait une journée entière sans contraintes, à quoi ressemblerait-elle ?','any',null),
  ('creativite','Dessine quelque chose en 60 secondes, prends-le en photo et envoie-le sans explication.','photo',60),
  ('creativite','Écris un haïku (5-7-5) sur ce que tu vois en ce moment.','text',null),
  ('photo','Photographie une couleur qui te ressemble aujourd''hui.','photo',null),
  ('photo','Envoie la vue depuis l''endroit où tu te trouves, sans dire où tu es.','photo',null),
  ('audio','Enregistre un son de ton environnement. À moi de deviner ce que c''est.','audio',20),
  ('audio','Chante (ou fredonne) dix secondes d''une chanson qui te rappelle un bon moment.','audio',10),
  ('audace_douce','Dis-moi un compliment que tu n''as jamais osé formuler.','any',null),
  ('audace_douce','Avoue une petite habitude un peu étrange que tu as.','any',null),
  ('audace_douce','Raconte un moment où tu as été fier ou fière de toi récemment.','any',null),
  ('audace_douce','Partage un rêve un peu fou que tu n''as encore jamais dit à voix haute.','any',null),
  ('improvisation','Réponds à cette question en mode présentateur météo : comment te sens-tu aujourd''hui ?','audio',30),
  ('improvisation','Invente une recette avec ce qu''il y a dans ta cuisine en ce moment.','any',null),
  ('decouverte','Recommande-moi un film, une série ou un livre en une seule phrase.','text',null),
  ('complicite','Quelle est la première chose dont tu te souviens à mon sujet ?','any',null),
  ('creativite','Crée un nom de code pour nous deux et explique-le.','text',null),
  ('complicite','Envoie trois emojis qui résument ta semaine. À moi de deviner l''histoire.','text',null),
  ('decouverte','Raconte un lieu de ton enfance que tu aimerais me montrer un jour.','any',null),
  ('photo','Prends une photo de ton objet préféré et raconte son histoire.','photo',null),
  ('improvisation','Tu as 20 secondes pour me convaincre de quelque chose de complètement absurde.','audio',20),
  ('audace_douce','Écris-moi trois mots que tu n''écris à personne d''autre.','text',null);
