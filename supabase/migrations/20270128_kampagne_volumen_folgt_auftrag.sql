-- Altdaten: Bis zum 15.12.2026 (a6a776b0) zog "Auftrag bearbeiten" die Kopien
-- kampagne.volumen und kampagne.creator_budget nicht mit. Aufträge mit genau
-- einer Kampagne bekommen hier die Werte des Auftrags. Aufträge mit mehreren
-- Kampagnen bleiben unverändert, ihre Aufteilung legt das Team fest.
--
-- Stand vor der Korrektur (kampagne.id: volumen / creator_budget):
--   e1a0c4c0-2979-4521-a100-0d571af076e5  AOC – Q4 2026 - FK                          240000 / 214500
--   b338934a-44b2-4a85-87ee-e52f75f3af04  Fremdkosten: MagentaSport-Aktionsangebots     7500 / 4000
--   4329395f-795e-4200-917d-c31f186db42d  Agenturkosten: Telekom für Social Media Q4   60000 / 0
--   d80cd97b-d50d-4a6d-86b5-5879b9f7b776  Catrice Erweiterung von Nutzungsrechten          0 / 2150
--   db10480e-932c-452a-aa0c-0a430704218a  Kenwood Q4                                    7500 / 7132.5
--   dfc5903e-2628-4875-be76-c9c00fe79ff7  Agenturkosten: Telekom / Office Produktion    8350 / 750

UPDATE public.kampagne k
SET volumen = a.nettobetrag,
    creator_budget = COALESCE(a.creator_budget, k.creator_budget)
FROM public.auftrag a
WHERE a.id = k.auftrag_id
  AND a.nettobetrag IS NOT NULL
  AND k.volumen IS NOT NULL
  AND (SELECT count(*) FROM public.kampagne x WHERE x.auftrag_id = a.id) = 1
  AND (k.volumen IS DISTINCT FROM a.nettobetrag
       OR k.creator_budget IS DISTINCT FROM COALESCE(a.creator_budget, k.creator_budget));
