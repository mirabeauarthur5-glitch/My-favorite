alter publication supabase_realtime add table
  public.messages,
  public.message_reactions,
  public.conversation_reads,
  public.challenges,
  public.challenge_events,
  public.moments,
  public.surprises,
  public.notifications;

alter table public.message_reactions replica identity full;

create policy "mf_room_receive" on realtime.messages
  for select to authenticated
  using (public.is_member() and realtime.topic() = 'mf:room');
create policy "mf_room_send" on realtime.messages
  for insert to authenticated
  with check (public.is_member() and realtime.topic() = 'mf:room');

create extension if not exists pg_cron;
select cron.schedule('mf-release-surprises', '* * * * *', $$select public.release_due_surprises()$$);
