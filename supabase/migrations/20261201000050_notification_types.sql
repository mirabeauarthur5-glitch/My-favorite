-- Élargit les types de notification aux nouveaux modules (DICE, surnoms, encouragements, messages).
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('challenge', 'challenge_done', 'surprise', 'moment', 'message', 'dice', 'nickname', 'encourage'));
