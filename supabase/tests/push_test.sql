-- MY FAVORITE — test de la chaîne push (une transaction, toujours annulée).
-- Vérifie : notification de message groupée, réservation par push_claim, pas de double envoi,
-- heures calmes respectées (pas de push, mais la notification reste visible dans l'app).
-- Le secret est lu dans Vault : rien de sensible dans ce fichier.
begin;
create temp table s as select decrypted_secret as v from vault.decrypted_secrets where name = 'push_dispatch_secret';
delete from public.authorized_members;
insert into public.authorized_members (email) values ('p-a@test.invalid'), ('p-b@test.invalid');
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at) values
 ('00000000-0000-4000-a000-0000000000aa','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-a@test.invalid','{}','{}',now(),now()),
 ('00000000-0000-4000-a000-0000000000bb','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p-b@test.invalid','{}','{}',now(),now());
update public.profiles set display_name = 'Testeur A' where id = '00000000-0000-4000-a000-0000000000aa';
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
 ('00000000-0000-4000-a000-0000000000bb','https://push.example.test/b','p','a');
insert into public.messages (client_id, sender_id, kind, body) values (gen_random_uuid(),'00000000-0000-4000-a000-0000000000aa','text','Coucou toi');
insert into public.messages (client_id, sender_id, kind, body) values (gen_random_uuid(),'00000000-0000-4000-a000-0000000000aa','text','Encore moi');
do $$ declare n int; begin
  select count(*) into n from public.notifications where user_id='00000000-0000-4000-a000-0000000000bb' and type='message';
  if n <> 1 then raise exception 'FAIL: % notifications de message (attendu 1)', n; end if;
end $$;
create temp table r1 as select * from public.push_claim((select v from s));
do $$ declare n int; t text; b text; begin
  select count(*), max(title), max(body) into n, t, b from r1;
  if n <> 1 or t <> 'Testeur A' or b <> 'Coucou toi' then raise exception 'FAIL: claim % % %', n, t, b; end if;
end $$;
do $$ declare n int; begin
  select count(*) into n from public.push_claim((select v from s));
  if n <> 0 then raise exception 'FAIL: double envoi'; end if;
end $$;
insert into public.notification_preferences (user_id, quiet_start, quiet_end)
 values ('00000000-0000-4000-a000-0000000000bb', ((now() at time zone 'Africa/Brazzaville') - interval '1 hour')::time, ((now() at time zone 'Africa/Brazzaville') + interval '1 hour')::time)
 on conflict (user_id) do update set quiet_start = excluded.quiet_start, quiet_end = excluded.quiet_end;
update public.notifications set read_at = now() where user_id='00000000-0000-4000-a000-0000000000bb';
insert into public.messages (client_id, sender_id, kind, body) values (gen_random_uuid(),'00000000-0000-4000-a000-0000000000aa','text','Troisième');
do $$ declare n int; begin
  select count(*) into n from public.push_claim((select v from s));
  if n <> 0 then raise exception 'FAIL: push envoyé pendant les heures calmes'; end if;
  select count(*) into n from public.notifications where user_id='00000000-0000-4000-a000-0000000000bb' and body='Troisième';
  if n <> 1 then raise exception 'FAIL: notification in-app absente pendant heures calmes'; end if;
end $$;
select 'PUSH OK' as result;
rollback;
