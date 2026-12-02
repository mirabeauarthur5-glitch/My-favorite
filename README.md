# MY FAVORITE

*Some connections deserve their own space.*

Application web privée, mobile-first (PWA), réservée à **deux comptes autorisés**. Pas de séries, pas de scores, pas de délais imposés : un espace doux et à deux.

## Sections

| Section | Ce qu'on y fait |
| --- | --- |
| **Accueil** | Vue du jour : défi du jour, surprises disponibles, derniers moments. |
| **Chat** | Temps réel, audios avec waveform, photos, fichiers, réactions, réponses, édition / suppression, « Vu », indicateur d'écriture, présence, position ponctuelle, recherche. |
| **Défis** | Défi du jour, bibliothèque de 35 idées, défis personnalisés, accepter / reporter / refuser / remplacer, réponses texte-photo-audio, validation. |
| **Moments & albums** | Timeline des souvenirs (photos, audios, mots, défis relevés, dates) et albums partagés. |
| **Surprises** | Petits mots, lettres, messages programmés, surprises scellées jusqu'à leur date. |
| **DICE** | Jeu de questions à deux ; chacun peut répondre en privé. Questions de la bibliothèque, ou générées par Gemini si une clé est configurée. |
| **Découvrir** | Petites expériences guidées pour mieux se connaître. |
| **Profils, « Lui » & surnoms** | Profil de chacun, sections « À propos » tenues par la personne créatrice, surnoms proposés puis acceptés. |
| **Muse** | Confidente IA **personnelle et chiffrée** : rien n'est visible par l'autre personne ; le serveur ne stocke que du texte chiffré. |
| **Réglages** | Prénom, présence, confirmations de lecture, notifications, thème, installation PWA. |

Toutes les fonctions IA se dégradent proprement : sans clé Gemini, l'app propose la bibliothèque ou affiche « indisponible pour le moment ».

## Stack

Next.js 15 (App Router) · React 19 · TypeScript strict · Tailwind CSS 4 · Supabase (Auth par code e-mail, Postgres + RLS, Realtime, Storage privé, pg_cron) · Gemini (côté serveur uniquement) · Framer Motion · Lucide · Zod · Vitest · PWA (service worker, page hors ligne) · Vercel.

## Démarrer en local

```bash
cp .env.example .env.local   # renseigner Supabase (et Gemini si disponible)
npm install
npm run dev                  # http://localhost:3000
```

Le service worker n'est enregistré qu'en production (`npm run build && npm start` pour le tester).

## Variables d'environnement

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | oui | URL du projet Supabase. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | oui | Clé publique (anon / publishable). Jamais la clé `service_role`. |
| `GEMINI_API_KEY_PRIMARY` | non | Clé Gemini principale (serveur uniquement). |
| `GEMINI_API_KEY_SECONDARY` | non | Clé de repli, utilisée seulement sur 429 / 5xx / délai dépassé. |
| `GEMINI_API_KEY_TERTIARY` | non | Second repli. |
| `GEMINI_API_KEY` | non | Ancienne variable unique, lue si `GEMINI_API_KEY_PRIMARY` est absente. |
| `GEMINI_MODEL` | non | Modèle (défaut : `gemini-3.5-flash-lite`). |
| `GEMINI_TIMEOUT_MS` | non | Délai par appel (défaut : 20000). |
| `GEMINI_MAX_RETRIES` | non | Nombre de bascules vers la clé suivante (défaut 2, max 3). |

Aucune variable Gemini ne doit commencer par `NEXT_PUBLIC_`. Sur Vercel, les déclarer dans *Settings → Environment Variables* (Production et Preview).

## Base de données

Les migrations sont dans `supabase/migrations/` (voir `supabase/README.md`). Elles s'appliquent dans l'ordre des noms de fichier, via `supabase db push` ou l'éditeur SQL.

### Autoriser les deux adresses

Seules les adresses présentes dans `public.authorized_members` (2 au maximum, contrôle en base) peuvent créer un compte. Dans l'éditeur SQL (rôle `postgres`) :

```sql
insert into public.authorized_members (email)
values ('premiere@exemple.com'), ('seconde@exemple.com');   -- en minuscules
```

Chaque personne se connecte ensuite avec son e-mail ; son compte est relié automatiquement et un profil est créé.

### Désigner la personne créatrice

Certaines sections (« À propos ») ne sont modifiables que par la personne créatrice :

```sql
update public.authorized_members set role = 'creator' where email = 'premiere@exemple.com';
```

Un seul `creator` est possible ; l'autre garde le rôle `partner` (défaut).

### Réglages Auth Supabase

- *Authentication → URL Configuration* : Site URL = l'URL de production ; ajouter `https://<domaine>/auth/confirm` aux Redirect URLs (et `http://localhost:3000/auth/confirm` pour le local).
- *Authentication → Email Templates → Magic Link* : inclure `{{ .Token }}` pour recevoir un code à 6 chiffres.
- *Authentication → Providers → Email* : désactiver les inscriptions ouvertes n'est pas nécessaire (le trigger refuse toute adresse non autorisée), mais c'est recommandé.
- En production, configurer un **SMTP personnalisé** (*Authentication → SMTP*) : l'envoi par défaut de Supabase est très limité.

## Tests

```bash
npx vitest run                       # tous les tests unitaires
npx vitest run tests/gemini.test.ts  # service Gemini (fetch simulé : repli de clés, blocage, JSON)
npx tsc --noEmit                     # types
```

Tests e2e des parcours publics (`tests/e2e/public.spec.mjs` : redirections vers `/login`, page de connexion, validation de l'e-mail, thème sombre, `/offline`, manifeste, absence de défilement horizontal à 360 px, contrôles d'accessibilité de base). Ils utilisent `node:test` et un Playwright **déjà installé globalement** (résolu via `NODE_PATH`) : rien à ajouter au `package.json`, aucun `npm install`.

```bash
npm run build
npx next start -p 3100 &             # .env.local suffit (une clé anon factice convient)
node --test tests/e2e/*.mjs          # E2E_URL=http://localhost:3100 par défaut
pkill -f next-server                 # arrêter le serveur
```

Si Playwright n'est pas trouvé : `NODE_PATH="$(npm root -g)" node --test tests/e2e/*.mjs`. Sous Node 22, `node --test` n'accepte pas un dossier seul : passer le motif `tests/e2e/*.mjs`.

Tests RLS (une transaction annulée par `ROLLBACK`, aucune donnée ne reste) :

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
```

Ils créent deux membres et un compte non autorisé, puis vérifient : l'inconnu ne lit rien, une surprise reste invisible avant sa date, personne ne modifie le message de l'autre, un troisième membre est refusé, et (si les tables existent) que les réponses DICE privées, Muse, surnoms et « À propos » restent protégés.

## Vérifications manuelles avant mise en production

**Notifications push sur iPhone**
- iOS 16.4 ou plus ; ouvrir le site dans Safari → Partager → *Sur l'écran d'accueil*, puis lancer l'app **depuis l'icône** (le push n'existe pas dans un onglet Safari).
- Réglages → Notifications : autoriser, puis vérifier dans *Réglages iOS → Notifications → MY FAVORITE*.
- Envoyer une surprise immédiate depuis l'autre compte, app fermée : la notification doit s'afficher et ouvrir `/surprises`.
- Note : l'envoi serveur (clés VAPID + expéditeur) n'est pas encore branché ; le service worker sait déjà afficher et ouvrir les notifications.

**Micro réel**
- Sur iPhone (Safari / PWA) et Android (Chrome) : enregistrer un audio dans le chat, vérifier la demande d'autorisation, la waveform, l'envoi, la lecture par l'autre personne, et le comportement en refusant le micro (message clair, pas de blocage).
- Tester avec AirPods / casque Bluetooth et en mode silencieux.

**E-mails de production**
- Avec le SMTP personnalisé : recevoir le code sur les deux adresses (Gmail, iCloud…), vérifier qu'il n'arrive pas en indésirables, que le code à 6 chiffres et le lien fonctionnent, et qu'une adresse non autorisée est refusée avec un message clair.

**Divers**
- Mode avion : une navigation affiche la page « Hors connexion » et se recharge au retour du réseau.
- Une URL inconnue affiche « Cette page s'est égarée. ».
- Thème sombre automatique lisible sur chaque écran.

## Sécurité

- RLS activé sur toutes les tables ; chaque politique repose sur `is_member()`, `auth.uid()` et `partner_id()`.
- Storage privé (`private-media`) : chacun écrit dans son dossier ; les médias d'une surprise restent illisibles avant sa date.
- Les clés Gemini ne quittent jamais le serveur ; aucun contenu n'est journalisé.
- Revue du 2026-12-01 : correctifs proposés dans `supabase/migrations/20261201000500_security_fixes.sql`.
