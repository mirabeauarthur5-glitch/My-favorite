# MY FAVORITE

*Some connections deserve their own space.*

Application web privée, mobile-first, réservée à deux comptes autorisés.

## Sections
- **Chat** — temps réel, audios avec waveform, photos, fichiers, réactions, réponses, édition/suppression, « Vu », indicateur d'écriture, présence, partage de position ponctuel, recherche.
- **Défis** — défi du jour, bibliothèque de 35 idées, défis personnalisés, accepter / reporter / refuser / remplacer, réponses texte-photo-audio, validation.
- **Moments** — timeline des souvenirs (photos, audios, mots, défis relevés, dates).
- **Surprises** — petits mots, lettres, messages programmés, surprises scellées.
- **Réglages** — prénom, présence, confirmations de lecture, notifications, installation PWA.

## Stack
Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Auth OTP email, Postgres + RLS, Realtime, Storage privé, pg_cron) · Framer Motion · Lucide · PWA · Vercel.

## Démarrer en local
```bash
cp .env.example .env.local   # renseigner l'URL et la clé publishable Supabase
npm install
npm run dev
```

## Accès
Seules les adresses présentes dans `public.authorized_members` (2 max) peuvent créer un compte :
```sql
insert into public.authorized_members (email) values ('premiere@exemple.com'), ('seconde@exemple.com');
```

## Supabase — réglages Auth
- *Authentication → URL Configuration* : Site URL = l'URL Vercel ; ajouter `https://<domaine>/auth/confirm` aux Redirect URLs.
- *Authentication → Email Templates → Magic Link* : inclure `{{ .Token }}` pour recevoir un code à 6 chiffres (le lien fonctionne aussi).
