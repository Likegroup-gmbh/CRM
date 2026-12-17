// videoBrowserKalenderData.js
// Daten des Kalenders im Videos-Tab (CONTEXT.md "Kalender (Videos-Tab)"): Kooperationsvideos der Kampagne
// mit ihrem Posting-Datum. Eigene Abfrage statt Baum des Spaltenbrowsers, weil der Umfang
// "Gesamte Kampagne" über die Produktion hinausgeht. RLS filtert serverseitig.

import { koopGehoertZurLinie } from '../produktion/ProduktionService.js';
import { videoName } from './videoBrowserFormat.js';
import { sortBy } from './videoBrowserRow.js';
import { formatDateLocal, parseDateOnly } from '../../core/calendarDates.js';
import { sucheBegriffe, sucheNormal, trifft } from './videoBrowserSuche.js';

const SELECT = `
  id, kooperation_id, position, titel, thema, video_name, posting_datum, created_at, content_format, content_art,
  kooperation:kooperation_id!inner(
    id, name, produktion_id, briefing_id, kampagne_id,
    creator:creator_id(vorname, nachname, instagram, profilbild_url, profilbild_thumb_url),
    linie:briefing_id(id, aktivierung_name)
  )
`;

/** Alle Kooperationsvideos der Kampagne, mit und ohne Posting-Datum. */
export async function loadPostingVideos(kampagneId) {
  if (!window.supabase || !kampagneId) return [];
  const { data, error } = await window.supabase
    .from('kooperation_videos')
    .select(SELECT)
    .eq('kooperation.kampagne_id', kampagneId);
  if (error) throw error;
  return data || [];
}

/** Posting-Datum setzen (`YYYY-MM-DD`) oder mit `null` entfernen. */
export async function savePostingDatum(videoId, isoDate) {
  const { error } = await window.supabase
    .from('kooperation_videos')
    .update({ posting_datum: isoDate || null })
    .eq('id', videoId);
  if (error) throw error;
}

/** Zeilen mit geändertem Posting-Datum eines Videos (für sofortiges Umspringen und Rücksprung). */
export function mitPostingDatum(rows, videoId, isoDate) {
  return (rows || []).map(r => (r.id === videoId ? { ...r, posting_datum: isoDate || null } : r));
}

function creatorName(koop) {
  const c = koop?.creator || {};
  return [c.vorname, c.nachname].filter(Boolean).join(' ') || koop?.name || 'Creator';
}

const IG_HOST = /^(?:www\.)?instagram\.com$/i;

/**
 * Profil-URL aus Handle, `@handle` oder `https`-Adresse auf instagram.com.
 * Leer, `javascript:` und andere Hosts ergeben keine URL.
 */
export function instagramProfilUrl(wert) {
  const raw = String(wert || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' || !IG_HOST.test(url.hostname)) return '';
      return url.toString();
    } catch {
      return '';
    }
  }
  const handle = raw.replace(/^@/, '');
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return '';
  return `https://www.instagram.com/${handle}/`;
}

/** Video-Nummer wie im Spaltenbrowser: Position, sonst Rang nach Position und Anlage in der Kooperation. */
function nummernJeVideo(rows) {
  const jeKoop = new Map();
  rows.forEach((r) => {
    const key = r.kooperation_id || r.kooperation?.id;
    if (!jeKoop.has(key)) jeKoop.set(key, []);
    jeKoop.get(key).push(r);
  });
  const nr = new Map();
  jeKoop.forEach((list) => {
    sortBy(list, 'position', 'created_at').forEach((r, idx) => nr.set(r.id, r.position || idx + 1));
  });
  return nr;
}

function imUmfang(row, { umfang, produktionId, linieId }) {
  if (umfang === 'kampagne') return true;
  const koop = row.kooperation || {};
  if (produktionId && koop.produktion_id !== produktionId) return false;
  return koopGehoertZurLinie(koop, linieId);
}

function eintrag(row, nr) {
  const koop = row.kooperation || {};
  const linieId = koop.briefing_id || null;
  const titel = row.titel || row.thema || row.video_name || '';
  const day = parseDateOnly(row.posting_datum);
  const creator = creatorName(koop);
  const label = videoName(nr);
  const linieName = linieId ? (koop.linie?.aktivierung_name || 'Briefing') : '';
  return {
    id: row.id,
    kooperationId: koop.id || row.kooperation_id,
    produktionId: koop.produktion_id || null,
    contentFormat: row.content_format || [],
    contentArt: row.content_art || null,
    creator,
    instagramUrl: instagramProfilUrl(koop.creator?.instagram),
    creatorBild: koop.creator?.profilbild_thumb_url || koop.creator?.profilbild_url || null,
    nr,
    label,
    titel,
    postingDatum: day ? formatDateLocal(day) : null,
    suche: sucheNormal([creator, label, row.titel, row.thema, row.video_name, linieName].filter(Boolean).join(' '))
  };
}

export const nachCreator = (a, b) => a.creator.localeCompare(b.creator, 'de') || a.nr - b.nr;

/**
 * Alle Einträge im Umfang, mit und ohne Posting-Datum, unsortiert. Die Video-Nr. zählt über alle Zeilen.
 * Ohne Linie (V1) gehört eine Kooperation zu jeder Linie.
 * @param {object[]} rows - Ergebnis von loadPostingVideos
 * @param {{ umfang: 'auswahl'|'kampagne', produktionId?: string|null, linieId?: string|null }} scope
 */
export function videoEintraege(rows, scope = { umfang: 'kampagne' }) {
  const all = rows || [];
  const nr = nummernJeVideo(all);
  return all.filter(r => imUmfang(r, scope)).map(r => eintrag(r, nr.get(r.id)));
}

/** Textsuche des Videos-Tabs auf Einträge und Liste: Creator, Video-Nr., Titel, Thema, Videoname, Linie. */
export function filterListe(items, query) {
  const begriffe = sucheBegriffe(query);
  if (!begriffe.length) return items || [];
  return (items || []).filter(e => trifft(e.suche, begriffe));
}
