-- Compagnon de MUSE (animal 3D, couleur, nom), chiffré côté navigateur comme la persona.
alter table public.muse_prefs
  add column if not exists companion_ct text check (companion_ct is null or char_length(companion_ct) <= 1000),
  add column if not exists companion_nonce text check (companion_nonce is null or char_length(companion_nonce) between 12 and 32);
