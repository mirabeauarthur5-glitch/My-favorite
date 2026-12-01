-- Les fonctions de déclencheur ne doivent pas être appelables via /rest/v1/rpc.
-- (Les déclencheurs continuent de fonctionner : ils ne dépendent pas du droit EXECUTE de l'appelant.)
revoke all on function public.dice_answers_count() from public, anon, authenticated;
revoke all on function public.dice_session_notify() from public, anon, authenticated;
revoke all on function public.dice_sessions_guard() from public, anon, authenticated;
revoke all on function public.experience_answers_after() from public, anon, authenticated;
revoke all on function public.nicknames_after_insert() from public, anon, authenticated;
revoke all on function public.nicknames_before_insert() from public, anon, authenticated;
revoke all on function public.muse_touch_updated_at() from public, anon, authenticated;
