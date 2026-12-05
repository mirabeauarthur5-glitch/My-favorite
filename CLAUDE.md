# MY FAVORITE — mémoire du projet

App web privée (PWA, mobile d'abord) pour **deux comptes** : le créateur et sa partenaire. Tout le texte d'interface est en **français**, ton bref et chaleureux, titres serif avec point final (« Nos albums. »).
Plan d'origine : doc « MY FAVORITE — Phase 0 : audit et plan » (artifact claude.ai, Docs). Ses décisions par défaut ont **toutes été validées** par le propriétaire le 2026-12-01.

## État au 2026-12-01
- Refonte complète livrée et **en production** : https://my-favorite-eight.vercel.app (branche `main` = `refonte-v2`).
- Compte créateur inscrit et connecté. E-mail de la partenaire **ajouté** à `authorized_members` le 2026-12-04 (rôle `partner`, les 2 places sont prises). Son compte se crée à sa première connexion par code.
- Clé Gemini **ajoutée** sur Vercel le 2026-12-02 (`GEMINI_API_KEY_PRIMARY`, format `AQ.…`, marche sur l'API AI Studio `generativelanguage.googleapis.com`) avec `GEMINI_MODEL=gemini-3.5-flash-lite` (gemini-2.5-flash n'est plus ouvert aux nouveaux comptes). MUSE, l'analyse et les questions DICE générées sont actifs.

## 2026-12-04 — améliorations (branche `ameliorations-2026-12-04`)
- **Version précédente conservée** : branche `sauvegarde/v1-2026-12-04` (= commit `360b22e`, l'ancienne prod). Retour arrière : la redéployer, ou « Instant Rollback » dans Vercel.
- Sécurité : zod 4.6.7, overrides `postcss` ^8.5.34 et `sharp` ^0.35.6 → `npm audit --omit=dev` = 0 faille. `lib/http.ts` borne la taille des corps JSON des routes API (413) avant Zod.
- **Nos dates** (`/dates`, carte sur l'Accueil, ligne dans Profil) : table `couple_dates` (kind `together`|`yearly`|`once`, une seule `together`, 200 max, auteur figé), migration `20261204000100_nos_dates.sql` **appliquée**. Logique dans `lib/dates.ts` (fuseau Brazzaville, 29 février). Les anniversaires viennent de `profiles.birthday`. Inspiré du compteur « D-day » des apps de couple ; c'est un repère, pas un score.
- Profil créateur renommé **« Mirabeau Arthur »** (demande du propriétaire). « Parlons de … » affiche le **nom complet** (`fullName`), pas le prénom seul.
- Accueil de la personne invitée : fin de `/bienvenue` = « Bienvenue chez toi. {hôte} a préparé cet espace pour toi » ; carte `components/ChezToi.tsx` sur l'Accueil (prénom, photo, anniversaire, ambiance ; coches, aucun compteur ; fermable, clé `mf-chez-toi-ferme`), jamais montrée au créateur. Un nom encore égal au début de l'e-mail n'est pas affiché dans la salutation.
- Bibliothèques mises à jour le 2026-12-05 (supabase-js 2.120, @supabase/ssr 0.12, React 19.3, Tailwind 4.3). `framer-motion` reste en 12.23.x : `motion-dom`/`motion-utils` sont figés dans `overrides`, à monter ensemble. Next.js 15.5.29 = dernier correctif de la branche 15. La branche 15 approche de sa fin de support : prévoir une migration vers Next 16 (chantier séparé, à tester).

## Infra
| Service | Référence |
|---|---|
| GitHub | `mirabeauarthur5-glitch/My-favorite` (public !) — ne jamais committer de secret ni d'adresse e-mail en clair |
| Supabase | projet `my-favorite`, ref `sibywfjosjvonsjveeva`, région eu-west-3 |
| Vercel | projet `my-favorite` (`prj_11DyFBHDxhcgTMdBfabWpx8D8EyB`, team `team_GAEeABdtExMLCyH2jUvFYZbL`), prod = push sur `main` |
| E-mails | **Envoi intégré de Supabase** (2 e-mails/heure, gratuit) depuis le 2026-12-01. Brevo abandonné : un expéditeur @gmail.com est rejeté/spam par Gmail (règle DMARC). Réglages Brevo conservés pour mémoire : hôte `smtp-relay.brevo.com:587`, identifiant `b397af001@smtp-brevo.com` |

Sauvegardes : branches `sauvegarde/v1-2026-12-04` et `sauvegarde/v2-2026-12-05` (retour arrière). Supabase est en offre gratuite : **aucune sauvegarde automatique des données** et pause après une semaine sans activité.
Copie des données : `public.export_backup(secret)` (migration `20261205000400_export_donnees.sql`, secret Vault `backup_export_secret`) renvoie toutes les tables en JSON, sauf `push_subscriptions` et les photos du Storage. Une tâche planifiée Claude l'enregistre le 1er de chaque mois dans les fichiers du projet (`my-favorite/sauvegardes/`).

Variables Vercel présentes : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_DISPATCH_SECRET`, `BREVO_SMTP_KEY` (non utilisée par le code : les e-mails passent par Supabase).
Gemini : `GEMINI_API_KEY_PRIMARY` (projet Google 1014130497887) + `GEMINI_API_KEY_SECONDARY` (projet 382607427257, repli sur 429/5xx/délai) + `GEMINI_MODEL` présents ; `_TERTIARY` facultatif. `SUPABASE_SERVICE_ROLE_KEY` n'est pas configurée.

Supabase Auth (réglé via l'API de gestion) : code e-mail **6 chiffres**, valable **300 s**, Site URL = prod, redirections prod + préversions. Modèles « Magic Link » et « Confirm signup » = `supabase/templates/code-connexion.html` (version « elle » / version « lui » selon `.Email`, ton joueur ; objets personnalisés aussi). Dans le dépôt, l'adresse du créateur est remplacée par `EMAIL_DU_CREATEUR` (dépôt public, audit du 2026-12-05) : la remettre avant de coller un modèle dans Supabase, et dans les objets.

## Stack et structure
Next.js 15 App Router, React 19, TypeScript strict, Tailwind 4, Supabase (Auth OTP e-mail, Postgres + RLS, Realtime, Storage privé, pg_cron, pg_net, Vault), framer-motion, lucide-react, zod, web-push, Vitest.
- `app/(app)/` : accueil, chat, dice, decouvrir, challenges, moments, surprises, muse, profil, surnoms, lui, settings, dates.
- `app/api/` : `dice/question`, `muse/chat`, `analysis`, `push/dispatch` (public dans le middleware, protégé par secret).
- `lib/ai/gemini.ts` : service Gemini commun (3 clés, repli sur 429/5xx/délai, jamais de contenu journalisé).
- `supabase/migrations/` : historique complet, **tout est appliqué** sur la base. Nouvelle migration = fichier ici + `apply_migration`.
- `supabase/tests/rls_test.sql`, `push_test.sql` : tests en transaction annulée (ROLLBACK).

## Design system (obligatoire)
Palette ivoire / vert forêt / terracotta / or doux, **jamais de noir** (le mode sombre est un vert forêt profond). Uniquement les jetons : `bg-paper`, `bg-surface`, `bg-surface-2`, `border-line`, `text-ink`, `text-mute`, `text-forest`/`bg-forest`, `text-on-forest`, `text-terracotta`, `text-danger`, `text-gold`, `bg-sage`. Classes : `.card`, `.card-hero`, `.btn` + `.btn-primary|ghost|danger`, `.input`, `.eyebrow`, `.chip`, `.sheet`, `.skeleton`. Polices DM Serif Display (titres) + DM Sans. Thème clair/sombre/auto via `localStorage["mf-theme"]` → `html[data-theme]`. Mascotte : ours SVG original (`components/Mascot.tsx`, `EmptyState`). Texte ≥ 12 px, cibles ≥ 44 px.
Navigation : 5 onglets (Accueil, Chat, DICE, Moments, Profil) + barre latérale ≥ 768 px.

## Règles produit (validées)
- Aucun score, série, pourcentage, délai imposé, culpabilisation ni comparaison entre les deux.
- Aucun prénom en dur : tout vient des profils. Le créateur = `authorized_members.role = 'creator'` (écrit « Parlons de {prénom} »).
- MUSE : chiffrée côté navigateur (AES-GCM, clé enveloppée par phrase secrète PBKDF2 ≥ 310 000 it.), mémoire désactivée par défaut, souvenir créé seulement sur « Retenir ceci ». Phrase oubliée = historique perdu.
- Analyse d'un message : seulement ses propres messages, avec consentement.
- **Appels audio et vidéo (2026-12-05)** : boutons dans l'en-tête du Chat. WebRTC pair à pair (`components/call/CallProvider.tsx` + `CallScreen.tsx`, sonneries WebAudio `tones.ts`), signalisation sur le canal Realtime privé `mf:call` (policies `mf_call_*`), une notification `call` (« X t'appelle ») via `ring_partner()` pour réveiller l'autre (push). Pendant l'appel : micro, caméra (remplacement de piste, sans renégociation), retourner la caméra, raccrocher. Migration `20261205000200_appels.sql`. ICE : `/api/call/ice` (STUN publics + TURN si `CLOUDFLARE_TURN_KEY_ID`/`CLOUDFLARE_TURN_API_TOKEN` ou `TURN_URLS`/`TURN_USERNAME`/`TURN_CREDENTIAL` sont définis). **Sans TURN, beaucoup de réseaux mobiles empêchent la connexion.**
- **Compagnon MUSE (2026-12-05)** : chacun choisit un petit animal 3D (ourson, chaton, lapin, renard, pingouin), sa couleur (palette de l'app) et son nom ; page `/muse/compagnon`, lien depuis MUSE et ses Réglages. Enregistré **chiffré** dans `muse_prefs.companion_ct/nonce` (migration `20261205000100_muse_compagnon.sql` appliquée). Le nom et l'animal sont envoyés à `/api/muse/chat` et MUSE parle sous ce nom. Rendu three.js (`components/muse/Companion3D.tsx`, chargé à la demande, arrêté hors écran ; image fixe si mouvement réduit, ourson SVG sans WebGL).
- Reportés : 2FA, code PIN, surprise « Playlist ». Retiré : « Qui peut vous trouver ? ».

## Motion design
- Kit commun : `lib/motion.ts` (DURATION, EASE, SPRING.{snappy,soft,gentle,pop}, variantes, `pressable`, `haptic()`), `components/motion` (`Stagger`/`Item`, `Confetti`, `LiveMascot`), transition d'écran dans `app/(app)/template.tsx`. Ne pas dupliquer.
- Confettis réservés à 3 moments : lancer de dés (1re question), défi relevé, surprise révélée.
- Toujours respecter `useReducedMotion()` (fondus seulement), n'animer que transform/opacity, ≤ 12 éléments en cascade.
- Première ouverture : `/bienvenue` (clé `localStorage["mf-onboarded"]`), « Revoir la présentation » dans Réglages.
- **3D (2026-12-05)** : ouverture à portes `components/onboarding/LaunchSplash.tsx` (une fois par session, app installée **et** navigateur), jetons `PERSPECTIVE`, `page3DVariants`, `rise3D`, `flipIn`, `cardFlip` dans `lib/motion.ts`, `Tilt3D` (carte inclinable + reflet), `<Item depth>`. Un élément qui garde une perspective ne doit pas contenir d'élément `position: fixed` (la transition d'écran retire la sienne en fin d'animation).
- **Porte avec la clé (2026-12-05)** : après chaque connexion (mot de passe, code ou lien e-mail), la connexion envoie vers `/accueil?porte=1` ; `components/onboarding/DoorGate.tsx` (dans `app/(app)/layout.tsx`, avant `LaunchSplash`) retire le paramètre et montre `DoorWelcome` : clé dorée à anneau en cœur, la porte s'ouvre, puis « Bienvenue à toi, ma belle inconnue ☺️♥️ » pour la personne invitée (demande du propriétaire), « Bon retour chez toi. » pour le créateur. Textes dans `lib/door.ts`. Toucher = passer, Entrée/Échap aussi. Remplace `LaunchSplash` pour cette session.
- À vérifier sur vrais téléphones : dés 3D et enveloppe (CSS preserve-3d, Safari iOS), zooms photo partagés, fluidité du chat et de Moments sur Android milieu de gamme.

## Connexion
- Écran par défaut : **e-mail + mot de passe** (`signInWithPassword`, message d'erreur neutre). Lien « Première connexion ou mot de passe oublié ? Recevoir un code » → code à 6 chiffres par e-mail (inchangé).
- Après la 1re connexion par code, carte « Choisis ton mot de passe » sur l'Accueil tant que `profiles.password_set` est faux ; page `/mot-de-passe` (min. 8 caractères, `updateUser`) aussi accessible depuis Réglages → Connexion.
- Modèles d'e-mail : **non modifiables** sur l'offre gratuite avec l'envoi intégré (erreur Supabase `entitlement_required`) → les e-mails partent avec les modèles par défaut de Supabase. `supabase/templates/bienvenue.html` (Confirm signup) et `code-connexion.html` (Magic Link) sont prêts pour le jour où un SMTP (domaine + Resend) est branché.

## Notifications push
Ligne dans `notifications` → déclencheur `pg_net` → `POST /api/push/dispatch` (en-tête `x-dispatch-secret`) → `push_claim(secret)` réserve les envois (préférences + heures calmes, fuseau Africa/Brazzaville) → web-push. Filet pg_cron chaque minute. Secrets Vault : `push_dispatch_secret`, `push_dispatch_url`. Messages de chat groupés (une notification non lue à la fois). Abonnement : Réglages → « Notifications sur cet appareil » (iPhone : app installée sur l'écran d'accueil).

## Commandes
```bash
npx tsc --noEmit
npx vitest run
npm run build
node --test tests/e2e/*.mjs   # après `npx next start -p 3100`
```
Conventions git : commits en français, branche de travail `refonte-v2`, prod = `main` (fusion en avance rapide).

## Reste à faire
- **Domaine pour les e-mails** : le propriétaire cherche un domaine (gratuit : DigitalPlat `.dpdns.org`, EU.org ; ou ~1–3 € chez Porkbun). Ensuite : DNS sur Cloudflare, Resend (gratuit) avec DKIM/SPF/DMARC, SMTP Resend dans Supabase, expéditeur `bonjour@<domaine>`. Pas de Google (refusé par le propriétaire).
- Si l'envoi intégré ignore les modèles personnalisés (e-mail en anglais avec seulement un lien), le lien marche quand même : `/auth/confirm` gère `code` et `token_hash`. Peut-être inviter la partenaire dans l'équipe Supabase pour que l'envoi intégré lui parvienne.
- Vérifier sur de vrais téléphones : push iPhone, micro, e-mails (procédures dans le README).
- Suppression du compte de connexion lui-même (auth.users) : demande la clé service_role, non configurée ; aujourd'hui seules les données sont effacées.
- Pas encore de tests e2e connectés (seulement les pages publiques).
