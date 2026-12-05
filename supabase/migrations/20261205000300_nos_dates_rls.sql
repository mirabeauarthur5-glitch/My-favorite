-- Audit du 2026-12-05 : auth.uid() évalué une seule fois par requête (et non par ligne).
alter policy "couple_dates_insert_self" on public.couple_dates
  with check (public.is_member() and created_by = (select auth.uid()));
