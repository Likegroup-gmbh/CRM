-- Casting-Tabelle: der CPM-Block (Engagement bis Link-CTR) steht direkt hinter Follower.
--
-- 20270108 hat den Block in allen gespeicherten Spaltenfolgen (creator_auswahl.column_order) nach
-- vorn gezogen. Danach haben Listen ihre Folge im Drawer "Tabelle anpassen" neu gespeichert, dabei
-- sind Warum passend?, Buchungsstatus, Kundenentscheidung und Rückmeldung Kunde wieder vor den
-- Block gerutscht (Apps & Service, Telekom Festnetz/MagentaTV/Mobilfunk, Altersvorsorge Influencer).
-- Eine gespeicherte Folge schlägt die Standardfolge im Code, deshalb sah man dort den Block erst
-- nach dem Wegscrollen der Status-Spalten.
--
-- Neue Folge je Liste: Plattform, Link, Follower, Engagement bis Link-CTR, Einladung, danach alle
-- übrigen Spalten in ihrer bisherigen Reihenfolge. Eigene Spalten (custom:…) hängen hinter der
-- Standardspalte, hinter der sie stehen (so speichert die App ihren Anker); steht eine hinter einer
-- Block-Spalte, bleibt sie dort.
--
-- Idempotent: ein zweiter Lauf ändert nichts mehr. Die Keys der abgeschalteten Spalten (Link,
-- Preis 12/30, 30er-Fenster) stehen mit im Block, das Frontend ignoriert sie, solange sie
-- abgeschaltet sind.
--
-- ROLLBACK: backups/2026-12-11-casting-column-order.json (id + column_order der geänderten Listen).

BEGIN;

WITH block(spalte, ord) AS (
  VALUES
    ('cp-col-plattform', 1), ('cp-col-link', 2), ('cp-col-follower', 3), ('cp-col-engagement', 4),
    ('cp-col-views-12', 5), ('cp-col-cpm-12', 6), ('cp-col-views-30', 7), ('cp-col-cpm-30', 8),
    ('cp-col-preis-stueck', 9), ('cp-col-prognose-cpm-12', 10), ('cp-col-prognose-cpm-30', 11),
    ('cp-col-link-klicks', 12), ('cp-col-link-ctr', 13)
),
liste AS (
  SELECT ca.id, ca.column_order AS folge
  FROM public.creator_auswahl ca
  WHERE jsonb_typeof(ca.column_order) = 'array'
    AND jsonb_array_length(ca.column_order) > 0
),
eintrag AS (
  SELECT l.id, e.spalte, e.pos, e.spalte LIKE 'custom:%' AS eigene
  FROM liste l,
       jsonb_array_elements_text(l.folge) WITH ORDINALITY AS e(spalte, pos)
),
-- Anker einer eigenen Spalte: die Standardspalte direkt davor (null = ganz vorn)
mit_anker AS (
  SELECT e.*,
         (SELECT s.spalte FROM eintrag s
           WHERE s.id = e.id AND NOT s.eigene AND s.pos < e.pos
           ORDER BY s.pos DESC LIMIT 1) AS anker
  FROM eintrag e
),
-- Standardspalten der neuen Folge: Block, Einladung, Rest (grp 1, 2, 3)
standard AS (
  SELECT l.id, b.spalte, 1 AS grp, b.ord::bigint AS rang
  FROM liste l CROSS JOIN block b
  UNION ALL
  SELECT m.id, m.spalte, 2, 0::bigint
  FROM mit_anker m
  WHERE m.spalte = 'cp-col-einladung'
  UNION ALL
  SELECT m.id, m.spalte, 3, m.pos
  FROM mit_anker m
  WHERE NOT m.eigene
    AND m.spalte <> 'cp-col-einladung'
    AND m.spalte NOT IN (SELECT spalte FROM block)
),
neu AS (
  SELECT s.id, s.spalte, s.grp, s.rang, 0 AS sub, 0::bigint AS pos
  FROM standard s
  UNION ALL
  SELECT m.id, m.spalte, COALESCE(s.grp, 0), COALESCE(s.rang, 0), 1, m.pos
  FROM mit_anker m
  LEFT JOIN standard s ON s.id = m.id AND s.spalte = m.anker
  WHERE m.eigene
),
folge AS (
  SELECT n.id, jsonb_agg(n.spalte ORDER BY n.grp, n.rang, n.sub, n.pos) AS neu
  FROM neu n
  GROUP BY n.id
)
UPDATE public.creator_auswahl ca
SET column_order = f.neu
FROM folge f
WHERE ca.id = f.id
  AND ca.column_order IS DISTINCT FROM f.neu;

COMMIT;
