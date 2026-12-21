-- Topf der Kampagnenliste wie im Frontend (kampagneBudgetPot, ADR 0106):
-- Creator-Budget der Kampagne, dann das des Auftrags, erst danach Volumen und Netto.
-- Der Funktionskörper weicht zwischen Umgebungen ab, ersetzt wird nur der COALESCE.
DO $$
DECLARE
  src text;
  neu text;
BEGIN
  src := pg_get_functiondef('public.get_kampagnen_list(integer, integer, text, jsonb)'::regprocedure);
  neu := replace(
    replace(
      src,
      'COALESCE(k.creator_budget, k.volumen, a.creator_budget, a.gesamt_budget, a.nettobetrag, 0)',
      'COALESCE(k.creator_budget, a.creator_budget, k.volumen, a.gesamt_budget, a.nettobetrag, 0)'
    ),
    'COALESCE(k.creator_budget, k.volumen, a.creator_budget, a.nettobetrag, 0)',
    'COALESCE(k.creator_budget, a.creator_budget, k.volumen, a.nettobetrag, 0)'
  );

  IF neu <> src THEN
    EXECUTE neu;
  ELSIF src NOT LIKE '%COALESCE(k.creator_budget, a.creator_budget, k.volumen%' THEN
    RAISE NOTICE 'get_kampagnen_list: _budgetTotal nicht gefunden, Funktion bleibt unverändert';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
