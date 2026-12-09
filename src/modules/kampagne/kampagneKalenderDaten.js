// kampagneKalenderDaten.js
// Daten der Sicht „Kalender“ auf der Kampagnenseite (kampagneKalender.js): die Kooperationsvideos
// kommen aus derselben Abfrage wie der Kalender im Videos-Tab (loadPostingVideos), dazu je Video die
// Datei, deren Poster die Karte zeigt: die jüngste finale, sonst die jüngste aktuelle Fassung.
// Die Dateien sind optional: fehlt das Leserecht, bleiben die Karten beim Platzhalter.

import { loadPostingVideos } from '../video-browser/videoBrowserKalenderData.js';

const CHUNK = 100;
const ASSET_SELECT = 'id, video_id, file_path, created_at, is_current, is_final';

const neuer = (a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''));

/** Je Video-ID die Datei fürs Poster. */
export function posterDateien(assets) {
  const out = new Map();
  [...(assets || [])].filter(a => a.file_path).sort(neuer).forEach((a) => {
    const bisher = out.get(a.video_id);
    if (!bisher || (a.is_final && !bisher.is_final)) out.set(a.video_id, a);
  });
  return out;
}

async function ladeAssets(videoIds) {
  const teile = [];
  for (let i = 0; i < videoIds.length; i += CHUNK) teile.push(videoIds.slice(i, i + CHUNK));
  const results = await Promise.all(teile.map(async (ids) => {
    const { data, error } = await window.supabase
      .from('kooperation_video_asset')
      .select(ASSET_SELECT)
      .in('video_id', ids)
      .or('is_final.eq.true,is_current.eq.true');
    if (error) {
      console.warn('Kalender: Dateien fürs Poster nicht lesbar', error.message || error);
      return [];
    }
    return data || [];
  }));
  return results.flat();
}

/**
 * Produktionen der Kampagne in der Reihenfolge der Kampagnenseite (älteste zuerst). `farbe` ist die gespeicherte
 * Wahl, ohne sie bestimmt die Reihenfolge die Farbe.
 */
async function ladeProduktionen(kampagneId) {
  if (!window.supabase || !kampagneId) return [];
  const { data, error } = await window.supabase
    .from('produktion')
    .select('id, name, farbe')
    .eq('kampagne_id', kampagneId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

/**
 * Farben an den Produktionen speichern (`produktion.farbe`).
 * @param {Record<string, number|null>} aenderungen - Produktions-ID → Index in PRODUKTION_FARBEN, null = automatisch
 */
export async function speichereProduktionFarben(aenderungen) {
  const results = await Promise.all(Object.entries(aenderungen).map(([id, farbe]) =>
    window.supabase.from('produktion').update({ farbe }).eq('id', id).select('id')));
  const fehler = results.find(r => r.error);
  if (fehler) throw fehler.error;
  // RLS lässt ein nicht erlaubtes Update ohne Fehler durch: dann kommt keine Zeile zurück
  if (results.some(r => !r.data?.length)) throw new Error('Produktion nicht änderbar');
}

/**
 * `mitProduktionen`: Aufrufer ohne Produktionsliste (Videos-Tab) bekommen sie mitgeladen.
 * @returns {Promise<{ rows: object[], dateien: Map<string, object>, produktionen?: object[] }>}
 */
export async function ladeKampagnenKalender(kampagneId, { mitProduktionen = false } = {}) {
  const [rows, produktionen] = await Promise.all([
    loadPostingVideos(kampagneId),
    mitProduktionen ? ladeProduktionen(kampagneId) : undefined
  ]);
  const dateien = rows.length ? posterDateien(await ladeAssets(rows.map(r => r.id))) : new Map();
  return produktionen ? { rows, dateien, produktionen } : { rows, dateien };
}
