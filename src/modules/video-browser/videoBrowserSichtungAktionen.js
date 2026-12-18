// videoBrowserSichtungAktionen.js
// Schreibpfade der Sichtung: Annehmen (alle Dateien des Content-Stücks in Sichtung), Zurück an Creator
// (gewählte Dateien in den SharePoint-Papierkorb, Kommentar als Rückmeldung, keine Feedbackschleife)
// und Rückmeldung an Creator (optional mit Überarbeitung, die die nächste Feedbackschleife öffnet).

import { ASSET_TABLE, deleteAsset } from '../../core/assetDelete.js';
import { updateStillCurrentFlags } from '../../core/stills/stillAssets.js';

const benutzer = () => ({ id: window.currentUser?.id || null, name: window.currentUser?.name || null });

/** is_current der Stories: je Slot die höchste Runde ohne Dateien in Sichtung (wie ablage/asset.js flagsFuer). */
async function updateStoryCurrentFlags(videoId) {
  const sb = window.supabase;
  const { data, error } = await sb.from(ASSET_TABLE.story).select('id, story_id, version_number, is_final, sichtung').eq('video_id', videoId);
  if (error) throw error;
  const slots = new Map();
  for (const a of data || []) {
    if (a.is_final || a.sichtung === 'in_sichtung') continue;
    if (!slots.has(a.story_id)) slots.set(a.story_id, []);
    slots.get(a.story_id).push(a);
  }
  const an = [];
  const aus = [];
  for (const liste of slots.values()) {
    const max = Math.max(...liste.map(a => a.version_number || 1));
    for (const a of liste) ((a.version_number || 1) === max ? an : aus).push(a.id);
  }
  if (aus.length) await sb.from(ASSET_TABLE.story).update({ is_current: false }).in('id', aus);
  if (an.length) await sb.from(ASSET_TABLE.story).update({ is_current: true }).in('id', an);
}

/** Alle Dateien des Content-Stücks in Sichtung annehmen. -> Anzahl. Videos gleicht der Trigger ab. */
export async function sichtungAnnehmen(videoId) {
  const sb = window.supabase;
  const { id } = benutzer();
  const werte = { sichtung: 'angenommen', angenommen_am: new Date().toISOString(), angenommen_von: id };
  const antworten = await Promise.all(Object.values(ASSET_TABLE).map(tabelle =>
    sb.from(tabelle).update(werte).eq('video_id', videoId).eq('sichtung', 'in_sichtung').select('id')));
  const fehler = antworten.find(r => r.error)?.error;
  if (fehler) throw fehler;
  await Promise.all([updateStillCurrentFlags(videoId), updateStoryCurrentFlags(videoId)]);
  return antworten.reduce((n, r) => n + (r.data?.length || 0), 0);
}

async function rueckmeldungEinfuegen(videoId, werte) {
  const { id, name } = benutzer();
  const { error } = await window.supabase.from('kooperation_video_rueckmeldung')
    .insert({ video_id: videoId, autor_benutzer_id: id, autor_name: name, ...werte });
  if (error) throw error;
}

/**
 * Gewählte Dateien zurück an den Creator: erst löschen, dann die Rückmeldung mit den Namen der
 * gelöschten Dateien. Schlägt eine Datei fehl, bleibt sie in Sichtung.
 * @param {Array<{ type: string, id: string, asset: object, name: string }>} dateien
 * @returns {Promise<{ zurueck: string[], fehler: string[] }>}
 */
export async function zurueckAnCreator(videoId, dateien, text) {
  const zurueck = [];
  const fehler = [];
  for (const d of dateien) {
    try {
      await deleteAsset({ type: d.type, id: d.id, asset: d.asset });
      zurueck.push(d.name);
    } catch (err) {
      console.error('Sichtung: Datei konnte nicht zurückgegeben werden', d.name, err);
      fehler.push(d.name);
    }
  }
  if (zurueck.length) await rueckmeldungEinfuegen(videoId, { art: 'zurueck', text, dateien: zurueck });
  return { zurueck, fehler };
}

export async function rueckmeldungSenden(videoId, text, ueberarbeitung) {
  await rueckmeldungEinfuegen(videoId, { art: 'rueckmeldung', text, ueberarbeitung: !!ueberarbeitung });
}

/** Für den Hinweis im Drawer: bisher angefragte Überarbeitungen und vereinbarte Feedbackschleifen. */
export async function ladeSchleifenInfo(videoId, kooperationId) {
  const sb = window.supabase;
  const [rms, vertraege] = await Promise.all([
    sb.from('kooperation_video_rueckmeldung').select('id').eq('video_id', videoId).eq('ueberarbeitung', true),
    sb.from('vertrag_kooperation').select('vertrag:vertrag_id(korrekturschleifen)').eq('kooperation_id', kooperationId)
  ]);
  const vereinbart = (vertraege.data || []).map(v => v.vertrag?.korrekturschleifen).find(k => Number(k) > 0) ?? null;
  return { bisher: rms.data?.length || 0, vereinbart: vereinbart == null ? null : Number(vereinbart) };
}
