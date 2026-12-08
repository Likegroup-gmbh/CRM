-- Casting-Tabelle: der CPM-Block steht direkt hinter dem Namen (Plattform, Follower, Engagement,
-- Views, Preis/Stück, Prognose-CPM, Link-Klicks, Link-CTR), danach die Einladung. Gespeicherte
-- Spaltenfolgen (creator_auswahl.column_order) schlagen die Standardfolge im Code, deshalb ziehen
-- wir den Block dort nach vorn. Alles andere bleibt in der bisherigen Reihenfolge dahinter,
-- eigene Spalten (custom:…) bleiben bei ihren Nachbarn.
--
-- Idempotent: ein zweiter Lauf ändert nichts mehr. Die Keys der abgeschalteten Spalten (Link,
-- Preis 12/30, 30er-Fenster) stehen mit im Block, das Frontend ignoriert sie, solange sie
-- abgeschaltet sind. Die alten Plattform-Keys (…-ig, …-tt, cpm-8) gehen im Block auf.
--
-- ROLLBACK: backups/2026-12-08-casting-column-order.json (id + column_order der 11 betroffenen Listen).

BEGIN;

WITH block(spalte, ord) AS (
  VALUES
    ('cp-col-plattform', 1), ('cp-col-link', 2), ('cp-col-follower', 3), ('cp-col-engagement', 4),
    ('cp-col-views-12', 5), ('cp-col-cpm-12', 6), ('cp-col-views-30', 7), ('cp-col-cpm-30', 8),
    ('cp-col-preis-stueck', 9), ('cp-col-prognose-cpm-12', 10), ('cp-col-prognose-cpm-30', 11),
    ('cp-col-link-klicks', 12), ('cp-col-link-ctr', 13)
),
alte_keys(spalte) AS (
  VALUES
    ('cp-col-link-ig'), ('cp-col-link-tt'), ('cp-col-follower-ig'), ('cp-col-follower-tt'),
    ('cp-col-engagement-ig'), ('cp-col-cpm-8'), ('cp-col-cpm-ig-8'), ('cp-col-cpm-ig-30')
)
UPDATE public.creator_auswahl ca
SET column_order = (
  SELECT jsonb_agg(t.spalte ORDER BY t.rang, t.ord)
  FROM (
    SELECT b.spalte, 0 AS rang, b.ord::bigint AS ord FROM block b
    UNION ALL
    SELECT 'cp-col-einladung', 1, 0 WHERE ca.column_order ? 'cp-col-einladung'
    UNION ALL
    SELECT e.spalte, 2, e.ord
    FROM jsonb_array_elements_text(ca.column_order) WITH ORDINALITY AS e(spalte, ord)
    WHERE e.spalte <> 'cp-col-einladung'
      AND e.spalte NOT IN (SELECT spalte FROM block)
      AND e.spalte NOT IN (SELECT spalte FROM alte_keys)
  ) t
)
WHERE jsonb_typeof(ca.column_order) = 'array'
  AND jsonb_array_length(ca.column_order) > 0;

COMMIT;
