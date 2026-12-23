-- Finanzbestand liefert kampagne.volumen mit, damit die Datenqualitätsseite
-- Abweichungen zwischen Auftragsvolumen und Kampagne melden kann.
-- Der Funktionskörper weicht zwischen Umgebungen ab, ersetzt wird nur die Kampagnen-Zeile.
DO $$
DECLARE
  src text;
  neu text;
BEGIN
  src := pg_get_functiondef('public.stakeholder_finanzbestand()'::regprocedure);
  neu := replace(
    src,
    '''creatoranzahl'', k.creatoranzahl
',
    '''creatoranzahl'', k.creatoranzahl,
        ''volumen'', k.volumen
'
  );

  IF neu <> src THEN
    EXECUTE neu;
  ELSIF src NOT LIKE '%''volumen'', k.volumen%' THEN
    RAISE NOTICE 'stakeholder_finanzbestand: Kampagnen-Zeile nicht gefunden, Funktion bleibt unverändert';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
