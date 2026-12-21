// dashboardZugangModell.js
// Reine Logik des Tabs „Dashboard-Zugang“ (Paper 09 · Dashboard-Zugang): Zustand der Zugangsleiste,
// Kooperationszeilen mit Vertrag und Freigabe, Suche und Statusfilter. Ohne DOM und ohne Supabase.

import { getVertragStatus, vertragStatusLabel } from '../../vertrag/vertragStatus.js';

export const FILTER_OPTIONEN = [
  { id: '', label: 'Alle' },
  { id: 'frei', label: 'Freigeschaltet' },
  { id: 'nicht', label: 'Nicht freigeschaltet' },
  { id: 'gesperrt', label: 'Gesperrt' }
];

export const FREIGABE_LABEL = { frei: 'Freigeschaltet', nicht: 'Nicht freigeschaltet', gesperrt: 'Gesperrt' };

/** frei | gesperrt | nicht. Gesperrt heißt: war freigeschaltet und wurde wieder gesperrt. */
export function freigabeStatus(freigabe) {
  if (!freigabe) return 'nicht';
  if (freigabe.gesperrt_am) return 'gesperrt';
  return freigabe.freigeschaltet_am ? 'frei' : 'nicht';
}

/**
 * Welche Zugangsleiste gezeigt wird.
 * aktiv: eigener aktiver Zugang. management: kein eigener, aber das Management hat einen.
 * widerrufen: nur widerrufene eigene. keiner: nie einer.
 */
export function zugangsZustand({ eigene = [], managementZugang = null } = {}) {
  const aktiv = eigene.find(z => !z.revoked_at);
  if (aktiv) return { art: 'aktiv', zugang: aktiv };
  if (managementZugang) return { art: 'management', zugang: managementZugang };
  const letzter = [...eigene].sort((a, b) => String(b.revoked_at).localeCompare(String(a.revoked_at)))[0];
  if (letzter) return { art: 'widerrufen', zugang: letzter };
  return { art: 'keiner', zugang: null };
}

/** Erster nicht abgelehnter Vertrag je Kooperation. */
function vertraegeJeKooperation(verknuepfungen) {
  const map = new Map();
  for (const v of verknuepfungen || []) {
    if (!v?.vertrag || v.vertrag.status === 'abgelehnt' || map.has(v.kooperation_id)) continue;
    map.set(v.kooperation_id, v.vertrag);
  }
  return map;
}

export function kampagnenName(kampagne) {
  return kampagne?.eigener_name || kampagne?.kampagnenname || '';
}

/**
 * @param {object[]} kooperationen - id, name, creator_id, kampagne
 * @param {object[]} freigaben - dashboard_kooperation-Zeilen
 * @param {object[]} vertragVerknuepfungen - vertrag_kooperation mit eingebettetem vertrag
 * @param {Map<string,string>} [creatorNamen]
 */
export function kooperationZeilen(kooperationen, freigaben, vertragVerknuepfungen, creatorNamen = new Map()) {
  const freigabeMap = new Map((freigaben || []).map(f => [f.kooperation_id, f]));
  const vertragMap = vertraegeJeKooperation(vertragVerknuepfungen);
  return (kooperationen || []).map((k) => {
    const freigabe = freigabeMap.get(k.id);
    const status = freigabeStatus(freigabe);
    const vertragKey = getVertragStatus(vertragMap.get(k.id) || null);
    return {
      id: k.id,
      name: k.name || 'Kooperation',
      kampagneId: k.kampagne?.id || null,
      kampagne: kampagnenName(k.kampagne),
      creatorId: k.creator_id || null,
      creatorName: creatorNamen.get(k.creator_id) || '',
      vertrag: { key: vertragKey, label: vertragKey === 'kein_vertrag' ? 'Kein Vertrag' : vertragStatusLabel(vertragKey) },
      status,
      seit: status === 'frei' ? freigabe.freigeschaltet_am : null,
      gesperrtAm: status === 'gesperrt' ? freigabe.gesperrt_am : null
    };
  });
}

export function filtereZeilen(zeilen, { suche = '', status = '' } = {}) {
  const begriff = suche.trim().toLowerCase();
  return zeilen.filter((z) => {
    if (status && z.status !== status) return false;
    if (!begriff) return true;
    return [z.name, z.kampagne, z.creatorName].some(t => t.toLowerCase().includes(begriff));
  });
}

/** Teilnehmer beider Zugänge (eigener + Management), zuletzt geöffnet zuerst. */
export function teilnehmerZeilen(gruppen) {
  return gruppen
    .flatMap(({ teilnehmer, rolle }) => (teilnehmer || []).map(t => ({
      id: t.id,
      name: t.name,
      rolle,
      zuletzt: t.last_seen_at || t.first_seen_at || null
    })))
    .sort((a, b) => String(b.zuletzt || '').localeCompare(String(a.zuletzt || '')));
}

export function linkAnzeige(token, host = window.location.host) {
  return `${host}/c/${token}`;
}
