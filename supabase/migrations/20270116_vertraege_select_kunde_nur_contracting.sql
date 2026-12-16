-- Kunden lesen aus vertraege nur noch Contracting-Verträge ihres Unternehmens.
--
-- Bisher (20261210_ablage_dokumente): vertraege_select ließ jeden Kunden alle Verträge seines
-- Unternehmens lesen, also auch UGC-, Influencer-, Videograf- und Model-Verträge samt Creator,
-- Vergütung (verguetung_netto = EK) und Dateilinks (datei_url, dropbox_file_url,
-- unterschriebener_vertrag_url). Die Oberfläche versteckt das (Tab Verträge, Spalte Vertrag),
-- die Datenbank nicht: ein Kunde mit gültigem Login konnte die Zeilen per API abfragen.
-- Spalten lassen sich per RLS nicht trennen, deshalb wird die Zeilenmenge enger.
--
-- Jetzt:
--   - Team (admin, mitarbeiter) und Investoren wie bisher alles
--   - alle anderen nur typ = 'Contracting' bei kunde_unternehmen_id in den eigenen Unternehmen.
--     Contracting braucht der Kunde im Bereich Contracts (Schalter contracting_sicht, Client-Gate).
--
-- Folgen:
--   - Die Spalte Vertrag der Kooperationstabelle ist für Kunden ohnehin ausgeblendet, ihre
--     Abfrage liefert für Kunden jetzt leer.
--   - Dateien in Storage-Buckets und SharePoint hängen an den Links der Zeile. Wer die Zeile
--     nicht liest, kennt den Link nicht. Ob die Buckets `vertraege` und `unterschriebene-vertraege`
--     privat sind und welche Policies auf storage.objects liegen, steht nicht im Repo (Dashboard).
--     Prüfen:
--       SELECT id, public FROM storage.buckets WHERE id IN ('vertraege', 'unterschriebene-vertraege');
--       SELECT policyname, cmd, roles, qual FROM pg_policies
--        WHERE schemaname = 'storage' AND tablename = 'objects'
--          AND (qual ILIKE '%vertraege%' OR with_check ILIKE '%vertraege%');
--
-- Vor dem Einspielen mit einem Kunden-Login testen: Contracts-Bereich lädt, die Kooperationstabelle
-- einer Produktion lädt, und
--   SELECT count(*) FROM vertraege WHERE typ <> 'Contracting'
-- liefert für den Kunden 0.
--
-- ROLLBACK (Stand 20261210_ablage_dokumente):
--   DROP POLICY IF EXISTS vertraege_select ON public.vertraege;
--   CREATE POLICY vertraege_select ON public.vertraege
--     FOR SELECT TO authenticated
--     USING (
--       (SELECT public.is_admin_or_mitarbeiter())
--       OR (SELECT public.is_investor())
--       OR kunde_unternehmen_id = ANY ((SELECT private.rls_my_unternehmen_ids())::uuid[])
--     );

BEGIN;

DROP POLICY IF EXISTS vertraege_select ON public.vertraege;
CREATE POLICY vertraege_select ON public.vertraege
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_or_mitarbeiter())
    OR (SELECT public.is_investor())
    OR (
      typ = 'Contracting'
      AND kunde_unternehmen_id = ANY ((SELECT private.rls_my_unternehmen_ids())::uuid[])
    )
  );

COMMIT;
