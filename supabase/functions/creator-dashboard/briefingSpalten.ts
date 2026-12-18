// Spalten von campaign_briefings, die das Creator-Dashboard liest: die Kundenliste aus
// src/modules/briefing/briefingSpalten.js ohne persona_ids (Personas sieht der Creator nicht).
// Explizit, nie '*': Altfelder wie verhandlungshinweis oder tkp bleiben draußen.
// CreatorDashboardBriefingSpalten.test.js hält beide Listen gleich.

export const DASHBOARD_BRIEFING_SPALTEN = [
  'id', 'aktivierung_name', 'bereich', 'is_draft', 'ist_altbestand', 'created_at', 'updated_at',
  'unternehmen_id', 'marke_id', 'kampagne_id', 'produktion_id', 'produkt_id',
  'nutzung_markenkanal', 'nutzung_paid_media', 'nutzung_creator_kanal',
  'plattformen', 'plattformen_weitere', 'seitenverhaeltnisse', 'seitenverhaeltnis_weitere',
  'videolaenge_von', 'videolaenge_bis', 'nutzungsrechte',
  'content_deadline', 'content_deadline_bis', 'go_live', 'go_live_bis',
  'beschreibung', 'kernbotschaft', 'aufgabe', 'vorgabe_pflicht', 'setting', 'vorgabe_donts', 'vorgabe_dos',
  'umsetzungsideen_eintraege', 'umsetzungsideen',
  'im_umsetzung', 'im_situationen', 'im_ideen_text',
  'pa_umsetzung', 'pa_situationen', 'pa_ideen_text',
  'os_umsetzung', 'os_situationen', 'os_ideen_text',
  'publish_channels', 'ad_channels', 'im_channels', 'os_channels', 'pa_channels',
  'videolaengen', 'pa_videolaengen', 'videolaenge_text', 'im_formatvorgaben', 'os_formatvorgaben',
].join(', ');

export const DASHBOARD_PRODUKT_SPALTEN = 'id, name, url, kurzbeschreibung, usp, loesung';
