alter function public.enforce_two_members() set search_path = '';
alter function public.touch_updated_at() set search_path = '';
alter function public.guard_message_update() set search_path = '';
alter function public.guard_message_insert() set search_path = '';

revoke execute on function public.handle_auth_user_created() from public, anon, authenticated;
revoke execute on function public.on_challenge_event() from public, anon, authenticated;
revoke execute on function public.on_surprise_insert() from public, anon, authenticated;
revoke execute on function public.enforce_two_members() from public, anon, authenticated;
revoke execute on function public.guard_message_update() from public, anon, authenticated;
revoke execute on function public.guard_message_insert() from public, anon, authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.release_due_surprises() from public, anon, authenticated;
revoke execute on function public.email_is_authorized(text) from public, anon, authenticated;

revoke execute on function public.is_member() from anon;
revoke execute on function public.partner_id() from anon;
revoke execute on function public.main_conversation_id() from anon;
revoke execute on function public.can_read_media(uuid, uuid) from anon;
revoke execute on function public.can_read_media_path(text) from anon;
revoke execute on function public.cancel_surprise(uuid) from anon;
revoke execute on function public.open_surprise(uuid) from anon;
revoke execute on function public.upcoming_surprises() from anon;
revoke execute on function public.mark_conversation(timestamptz, timestamptz) from anon;
revoke execute on function public.challenge_action(uuid, text, timestamptz) from anon;
revoke execute on function public.launch_challenge(uuid, text, public.challenge_category, public.challenge_response_type, integer, uuid) from anon;
revoke execute on function public.search_messages(text, int) from anon;
revoke execute on function public.daily_challenge() from anon;

alter default privileges in schema public revoke execute on functions from anon;
