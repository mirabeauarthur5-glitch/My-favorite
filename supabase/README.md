# Supabase — MY FAVORITE

Projet : `sibywfjosjvonsjveeva`.

## Migrations

| Fichier | État | Contenu |
| --- | --- | --- |
| `20261128180505_0001_core_membership.sql` | appliquée | Liste d'accès (2 max), profils, conversation, `is_member()`, `partner_id()`. |
| `20261128180507_0002_media_storage.sql` | appliquée | `media_assets`, bucket privé `private-media`, politiques Storage. |
| `20261128180526_0003_chat.sql` | appliquée | Messages, réactions, lectures, recherche. |
| `20261128180559_0004_challenges.sql` | appliquée | Modèles (35), défis, événements, RPC. |
| `20261128180615_0005_moments_surprises.sql` | appliquée | Moments, surprises, RPC d'ouverture / annulation. |
| `20261128180637_0006_notifications.sql` | appliquée | Préférences, abonnements push, notifications, triggers. |
| `20261128180638_0007_realtime_cron.sql` | appliquée | Publication Realtime, canal `mf:room`, tâche pg_cron des surprises. |
| `20261128180735_0008_hardening.sql` | appliquée | `search_path`, révocations d'EXECUTE. |
| `20261201000100_dice_decouvrir.sql` | à relire | DICE, Découvrir. |
| `20261201000200_muse.sql` | à relire | Muse (chiffré, strictement personnel). |
| `20261201000300_profils_surnoms_lui.sql` | à relire | Rôle `creator`, surnoms, sections « À propos ». |
| `20261201000400_albums_surprises.sql` | à relire | Albums, favoris, surprises anonymes. |
| `20261201000500_security_fixes.sql` | à relire | Correctifs de la revue de sécurité (privilèges, politiques, index). |

Les fichiers 0001–0008 sont l'export exact de `supabase_migrations.schema_migrations` : ne pas les modifier.

## Tests RLS

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls_test.sql
```

Une seule transaction terminée par `ROLLBACK`. Un échec lève `RLS FAIL: …`.
