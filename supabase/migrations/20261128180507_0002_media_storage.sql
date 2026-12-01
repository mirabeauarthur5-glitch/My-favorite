insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'private-media', 'private-media', false, 26214400,
  array[
    'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif',
    'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac','audio/wav','audio/x-m4a',
    'application/pdf','text/plain','text/csv',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/zip'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create type public.media_kind as enum ('image', 'audio', 'file');

create table public.media_assets (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind           public.media_kind not null,
  bucket         text not null default 'private-media' check (bucket = 'private-media'),
  path           text not null unique,
  mime_type      text not null check (mime_type !~* '^video/'),
  size_bytes     bigint not null check (size_bytes > 0 and size_bytes <= 26214400),
  original_name  text check (char_length(original_name) <= 200),
  duration_ms    integer check (duration_ms is null or duration_ms between 0 and 3600000),
  width          integer,
  height         integer,
  waveform       jsonb check (waveform is null or jsonb_typeof(waveform) = 'array'),
  created_at     timestamptz not null default now(),
  constraint media_path_owner check (split_part(path, '/', 1) = owner_id::text)
);
create index media_assets_owner_idx on public.media_assets (owner_id, created_at desc);
alter table public.media_assets enable row level security;

create policy "media_insert_own" on public.media_assets
  for insert to authenticated
  with check (public.is_member() and owner_id = auth.uid());
create policy "media_delete_own" on public.media_assets
  for delete to authenticated using (public.is_member() and owner_id = auth.uid());

create policy "media_objects_insert_own_folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'private-media'
    and public.is_member()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "media_objects_delete_own_folder" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'private-media'
    and public.is_member()
    and (storage.foldername(name))[1] = auth.uid()::text
  );
