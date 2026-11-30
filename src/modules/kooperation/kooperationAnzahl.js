// kooperationAnzahl.js
// Anzahl gebuchter Videos aus der Kooperationstabelle ändern. Plus legt ein leeres Content-Stück
// an (Kontingent der Kampagne wie im Formular geprüft). Minus entfernt nur das letzte Ausstehende
// Video ohne Konzept, Skript, Videoname und Freigabe; sonst bleibt die Anzahl stehen.

import { FormVideoHandler } from '../../core/form/logic/FormVideoHandler.js';
import { deleteVideoFull } from '../../core/VideoDeleteHelper.js';

const DATEI_TABELLEN = ['kooperation_video_asset', 'kooperation_story_asset', 'kooperation_bilder_asset'];

/** Nur nach den geladenen Feldern leer; die Dateien prüft hatDateien() in der DB. */
export function istLeeresStueck(video) {
  if (!video) return false;
  return !video.freigabe
    && !video.strategie_item_id
    && !video.skript_id
    && !String(video.video_name || '').trim()
    && !video.asset_url && !video.link_content && !video.folder_url && !video.story_folder_url
    && !video.currentAsset && !(video.finalAssets || []).length;
}

/** Letztes leeres Stück (höchste Position), sonst null. */
export function letztesLeeresStueck(videos) {
  return [...(videos || [])]
    .sort((a, b) => (b.position || 0) - (a.position || 0))
    .find(istLeeresStueck) || null;
}

async function hatDateien(videoId) {
  const counts = await Promise.all(DATEI_TABELLEN.map(async (tabelle) => {
    const { count, error } = await window.supabase.from(tabelle).select('id', { count: 'exact', head: true }).eq('video_id', videoId);
    if (error) throw error;
    return count || 0;
  }));
  return counts.some(Boolean);
}

async function setzeAnzahl(koopId, anzahl) {
  const { error } = await window.supabase.from('kooperationen').update({ videoanzahl: anzahl }).eq('id', koopId);
  if (error) throw error;
}

/**
 * @param {{ id: string, videoanzahl: number, kampagne_id?: string, creator_id?: string }} koop
 * @param {object[]} videos  alle Content-Stücke der Kooperation
 * @returns {Promise<object>} das neue Content-Stück
 */
export async function anzahlErhoehen(koop, videos, kampagneId) {
  const neu = (Number(koop.videoanzahl) || 0) + 1;
  const pruefung = await new FormVideoHandler().validateKooperationVideoLimit(
    null,
    { kampagne_id: kampagneId, videoanzahl: neu, creator_id: koop.creator_id },
    koop.id
  );
  if (!pruefung.isValid) throw new Error(pruefung.message);

  const position = Math.max(0, ...(videos || []).map(v => v.position || 0)) + 1;
  const { data, error } = await window.supabase
    .from('kooperation_videos')
    .insert({ kooperation_id: koop.id, position, einkaufspreis_netto: 0, verkaufspreis_netto: 0 })
    .select('*')
    .single();
  if (error) throw error;
  await setzeAnzahl(koop.id, neu);
  return data;
}

/** @returns {Promise<string>} ID des entfernten Content-Stücks */
export async function anzahlVerringern(koop, videos) {
  const stueck = letztesLeeresStueck(videos);
  if (!stueck || (videos || []).length <= 1) {
    throw new Error('Kein leeres Ausstehendes Video zum Entfernen. Inhalte zuerst am Content-Stück löschen.');
  }
  if (await hatDateien(stueck.id)) {
    throw new Error('Am letzten leeren Content-Stück liegen Dateien. Bitte dort zuerst löschen.');
  }
  const ergebnis = await deleteVideoFull(stueck.id);
  if (!ergebnis?.success) throw new Error(ergebnis?.error || 'Content-Stück konnte nicht entfernt werden');
  await setzeAnzahl(koop.id, Math.max(1, (Number(koop.videoanzahl) || 1) - 1));
  return stueck.id;
}
