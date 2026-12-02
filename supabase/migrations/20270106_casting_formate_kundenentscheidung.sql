-- Casting-Liste mit Formatzeilen (Reels, IG Stories, TikTok Videos, TikTok Stories).
--
-- Kundenentscheidung: Freigegeben und Noch unsicher als eigene Flags neben abgelehnt.
-- prio_1 / prio_2 bleiben als Altwerte stehen und werden nicht mehr angeboten.
--
-- Story-Statistiken sind nicht oeffentlich, sie kommen als Insights vom Creator. Der
-- Status haelt fest, ob sie angefragt oder schon da sind; Reichweite und Link-Klicks
-- tragen wir von Hand ein, die CTR rechnet die Tabelle.

ALTER TABLE creator_auswahl_items
  ADD COLUMN IF NOT EXISTS kunde_freigegeben boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kunde_freigegeben_am timestamptz,
  ADD COLUMN IF NOT EXISTS kunde_unsicher boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ig_story_status text NOT NULL DEFAULT 'nicht_angefragt',
  ADD COLUMN IF NOT EXISTS tt_story_status text NOT NULL DEFAULT 'nicht_angefragt',
  ADD COLUMN IF NOT EXISTS ig_story_reichweite integer,
  ADD COLUMN IF NOT EXISTS tt_story_reichweite integer,
  ADD COLUMN IF NOT EXISTS ig_story_link_klicks integer,
  ADD COLUMN IF NOT EXISTS tt_story_link_klicks integer;

ALTER TABLE creator_auswahl_items
  DROP CONSTRAINT IF EXISTS creator_auswahl_items_ig_story_status_check,
  ADD CONSTRAINT creator_auswahl_items_ig_story_status_check
    CHECK (ig_story_status IN ('nicht_angefragt', 'angefragt', 'erhalten')),
  DROP CONSTRAINT IF EXISTS creator_auswahl_items_tt_story_status_check,
  ADD CONSTRAINT creator_auswahl_items_tt_story_status_check
    CHECK (tt_story_status IN ('nicht_angefragt', 'angefragt', 'erhalten'));

ALTER TABLE creator_auswahl_items
  DROP CONSTRAINT IF EXISTS creator_auswahl_items_story_werte_check,
  ADD CONSTRAINT creator_auswahl_items_story_werte_check
    CHECK (
      COALESCE(ig_story_reichweite, 0) >= 0 AND COALESCE(tt_story_reichweite, 0) >= 0
      AND COALESCE(ig_story_link_klicks, 0) >= 0 AND COALESCE(tt_story_link_klicks, 0) >= 0
    );
