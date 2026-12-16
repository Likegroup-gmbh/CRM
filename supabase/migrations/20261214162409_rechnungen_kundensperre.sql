-- Creator-Rechnungen sind nie für Kunden sichtbar, egal über welchen Weg.
--
-- Stand vorher (live geprüft am 14.12.2026):
--   * rechnung_select_policy lässt über private.rls_my_unternehmen_ids() auch Kunden durch:
--     die Funktion liefert für Kunden ihre kunde_unternehmen. Damit konnten 161 Kunden
--     1581 Rechnungen ihrer Unternehmen per API lesen.
--   * doc_buckets_read_staff_kunde gibt Kunden Lesezugriff auf die Buckets rechnungen und
--     rechnung-belege (inkl. Auflisten). Für die Vertrags-Buckets bleibt das gewollt.
--   * rechnung_pdfs und rechnung_notizen sind schon nur intern lesbar; die Sperre kommt
--     trotzdem drauf, damit eine spätere permissive Policy sie nicht aufmacht.
--
-- RESTRICTIVE-Policies werden mit allen permissiven UND-verknüpft, sie schließen also
-- zusätzlich aus, ohne bestehende Rechte von Admin, Mitarbeiter oder Investor zu ändern.

create or replace function private.rls_ist_kunde()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.benutzer b
    where b.auth_user_id = (select auth.uid()) and b.rolle = 'kunde'
  );
$$;

revoke all on function private.rls_ist_kunde() from public;
grant execute on function private.rls_ist_kunde() to authenticated;

drop policy if exists rechnung_kein_kunde on public.rechnung;
create policy rechnung_kein_kunde on public.rechnung
  as restrictive for all to authenticated
  using (not (select private.rls_ist_kunde()))
  with check (not (select private.rls_ist_kunde()));

drop policy if exists rechnung_pdfs_kein_kunde on public.rechnung_pdfs;
create policy rechnung_pdfs_kein_kunde on public.rechnung_pdfs
  as restrictive for all to authenticated
  using (not (select private.rls_ist_kunde()))
  with check (not (select private.rls_ist_kunde()));

drop policy if exists rechnung_notizen_kein_kunde on public.rechnung_notizen;
create policy rechnung_notizen_kein_kunde on public.rechnung_notizen
  as restrictive for all to authenticated
  using (not (select private.rls_ist_kunde()))
  with check (not (select private.rls_ist_kunde()));

-- Storage: nur die beiden Rechnungs-Buckets, Verträge bleiben für Kunden lesbar
drop policy if exists rechnung_buckets_kein_kunde on storage.objects;
create policy rechnung_buckets_kein_kunde on storage.objects
  as restrictive for all to authenticated
  using (bucket_id not in ('rechnungen', 'rechnung-belege') or not (select private.rls_ist_kunde()))
  with check (bucket_id not in ('rechnungen', 'rechnung-belege') or not (select private.rls_ist_kunde()));
