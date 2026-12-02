-- Connexion par mot de passe : on retient si la personne a déjà choisi le sien
-- (Supabase ne l'expose pas côté client). Sert à afficher l'invitation « Choisis ton mot de passe ».
alter table public.profiles add column if not exists password_set boolean not null default false;
