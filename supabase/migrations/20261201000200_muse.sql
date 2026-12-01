-- MUSE : confidente privée chiffrée de bout en bout + analyses privées consenties.
-- Toutes les tables sont propres à un utilisateur (pas à l'espace du couple).
-- Aucune politique ne donne accès au/à la partenaire. Le serveur ne stocke que
-- des textes chiffrés (ct + nonce, base64) avec une clé que seul l'utilisateur détient.

-- ---------- utilitaire ----------
create or replace function public.muse_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- clé enveloppée ----------
create table if not exists public.muse_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  wrapped_key text not null check (char_length(wrapped_key) between 40 and 200),
  salt text not null check (char_length(salt) between 16 and 64),
  iterations integer not null check (iterations >= 310000 and iterations <= 10000000),
  key_version integer not null default 1 check (key_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- conversations ----------
create table if not exists public.muse_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title_ct text not null check (char_length(title_ct) <= 2000),
  title_nonce text not null check (char_length(title_nonce) between 12 and 32),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists muse_conversations_user_updated_idx on public.muse_conversations (user_id, updated_at desc);

-- ---------- messages ----------
create table if not exists public.muse_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.muse_conversations(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'muse')),
  ct text not null check (char_length(ct) <= 24000),
  nonce text not null check (char_length(nonce) between 12 and 32),
  created_at timestamptz not null default now()
);
create index if not exists muse_messages_conv_created_idx on public.muse_messages (conversation_id, created_at);
create index if not exists muse_messages_user_idx on public.muse_messages (user_id);

-- ---------- souvenirs (créés seulement sur demande explicite) ----------
create table if not exists public.muse_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ct text not null check (char_length(ct) <= 4000),
  nonce text not null check (char_length(nonce) between 12 and 32),
  created_at timestamptz not null default now()
);
create index if not exists muse_memories_user_created_idx on public.muse_memories (user_id, created_at desc);

-- ---------- préférences ----------
create table if not exists public.muse_prefs (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  memory_enabled boolean not null default false,
  tone text not null default 'douce' check (tone in ('douce', 'directe', 'joueuse')),
  persona_ct text check (persona_ct is null or char_length(persona_ct) <= 4000),
  persona_nonce text check (persona_nonce is null or char_length(persona_nonce) between 12 and 32),
  updated_at timestamptz not null default now()
);

-- ---------- analyses privées consenties ----------
create table if not exists public.shared_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  consent_at timestamptz not null,
  ct text not null check (char_length(ct) <= 8000),
  nonce text not null check (char_length(nonce) between 12 and 32),
  created_at timestamptz not null default now()
);
create index if not exists shared_analyses_user_msg_idx on public.shared_analyses (user_id, message_id);

-- ---------- triggers updated_at ----------
drop trigger if exists muse_keys_touch on public.muse_keys;
create trigger muse_keys_touch before update on public.muse_keys
  for each row execute function public.muse_touch_updated_at();
drop trigger if exists muse_conversations_touch on public.muse_conversations;
create trigger muse_conversations_touch before update on public.muse_conversations
  for each row execute function public.muse_touch_updated_at();
drop trigger if exists muse_prefs_touch on public.muse_prefs;
create trigger muse_prefs_touch before update on public.muse_prefs
  for each row execute function public.muse_touch_updated_at();

-- ---------- RLS ----------
alter table public.muse_keys enable row level security;
alter table public.muse_conversations enable row level security;
alter table public.muse_messages enable row level security;
alter table public.muse_memories enable row level security;
alter table public.muse_prefs enable row level security;
alter table public.shared_analyses enable row level security;

-- muse_keys
drop policy if exists muse_keys_select on public.muse_keys;
drop policy if exists muse_keys_insert on public.muse_keys;
drop policy if exists muse_keys_update on public.muse_keys;
drop policy if exists muse_keys_delete on public.muse_keys;
create policy muse_keys_select on public.muse_keys for select to authenticated using (user_id = (select auth.uid()));
create policy muse_keys_insert on public.muse_keys for insert to authenticated with check (user_id = (select auth.uid()));
create policy muse_keys_update on public.muse_keys for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy muse_keys_delete on public.muse_keys for delete to authenticated using (user_id = (select auth.uid()));

-- muse_conversations
drop policy if exists muse_conversations_select on public.muse_conversations;
drop policy if exists muse_conversations_insert on public.muse_conversations;
drop policy if exists muse_conversations_update on public.muse_conversations;
drop policy if exists muse_conversations_delete on public.muse_conversations;
create policy muse_conversations_select on public.muse_conversations for select to authenticated using (user_id = (select auth.uid()));
create policy muse_conversations_insert on public.muse_conversations for insert to authenticated with check (user_id = (select auth.uid()));
create policy muse_conversations_update on public.muse_conversations for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy muse_conversations_delete on public.muse_conversations for delete to authenticated using (user_id = (select auth.uid()));

-- muse_messages (la conversation doit aussi appartenir à l'utilisateur)
drop policy if exists muse_messages_select on public.muse_messages;
drop policy if exists muse_messages_insert on public.muse_messages;
drop policy if exists muse_messages_update on public.muse_messages;
drop policy if exists muse_messages_delete on public.muse_messages;
create policy muse_messages_select on public.muse_messages for select to authenticated using (user_id = (select auth.uid()));
create policy muse_messages_insert on public.muse_messages for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.muse_conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
);
create policy muse_messages_update on public.muse_messages for update to authenticated using (user_id = (select auth.uid())) with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.muse_conversations c where c.id = conversation_id and c.user_id = (select auth.uid()))
);
create policy muse_messages_delete on public.muse_messages for delete to authenticated using (user_id = (select auth.uid()));

-- muse_memories
drop policy if exists muse_memories_select on public.muse_memories;
drop policy if exists muse_memories_insert on public.muse_memories;
drop policy if exists muse_memories_update on public.muse_memories;
drop policy if exists muse_memories_delete on public.muse_memories;
create policy muse_memories_select on public.muse_memories for select to authenticated using (user_id = (select auth.uid()));
create policy muse_memories_insert on public.muse_memories for insert to authenticated with check (user_id = (select auth.uid()));
create policy muse_memories_update on public.muse_memories for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy muse_memories_delete on public.muse_memories for delete to authenticated using (user_id = (select auth.uid()));

-- muse_prefs
drop policy if exists muse_prefs_select on public.muse_prefs;
drop policy if exists muse_prefs_insert on public.muse_prefs;
drop policy if exists muse_prefs_update on public.muse_prefs;
drop policy if exists muse_prefs_delete on public.muse_prefs;
create policy muse_prefs_select on public.muse_prefs for select to authenticated using (user_id = (select auth.uid()));
create policy muse_prefs_insert on public.muse_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy muse_prefs_update on public.muse_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy muse_prefs_delete on public.muse_prefs for delete to authenticated using (user_id = (select auth.uid()));

-- shared_analyses : seulement l'auteur du message analysé, jamais le/la partenaire.
drop policy if exists shared_analyses_select on public.shared_analyses;
drop policy if exists shared_analyses_insert on public.shared_analyses;
drop policy if exists shared_analyses_delete on public.shared_analyses;
create policy shared_analyses_select on public.shared_analyses for select to authenticated using (user_id = (select auth.uid()));
create policy shared_analyses_insert on public.shared_analyses for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.messages m where m.id = message_id and m.sender_id = (select auth.uid()))
);
create policy shared_analyses_delete on public.shared_analyses for delete to authenticated using (user_id = (select auth.uid()));
-- Pas de politique update : une analyse se supprime et se refait.
