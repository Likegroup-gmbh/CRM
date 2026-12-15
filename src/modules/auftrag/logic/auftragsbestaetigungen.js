// auftragsbestaetigungen.js
// Auftragsbestätigungen eines oder mehrerer Aufträge laden, Rechte und Dateityp.
// Upload und Löschen erlaubt der Server nur Staff (ADR 0068).

import { mitDokumentAblage } from '../../../core/ablage/dokumentAblage.js';

export const AB_DOKUMENT_TYP = 'auftragsbestaetigung';

const AB_SELECT = mitDokumentAblage(
  'id, auftrag_id, dokument_typ, dateiname, dropbox_file_url, dropbox_file_path, dateigroesse, created_at',
  'auftragsdokument'
);

/** Map auftrag_id -> Auftragsbestätigungen, älteste zuerst. Wirft bei Fehlern. */
export async function ladeAuftragsbestaetigungen(auftragIds) {
  const map = new Map();
  const ids = Array.isArray(auftragIds) ? auftragIds.filter(Boolean) : [];
  if (!window.supabase || ids.length === 0) return map;
  const { data, error } = await window.supabase
    .from('auftrag_dokumente')
    .select(AB_SELECT)
    .in('auftrag_id', ids)
    .eq('dokument_typ', AB_DOKUMENT_TYP)
    .order('created_at', { ascending: true });
  if (error) throw error;
  for (const dok of data || []) {
    if (!map.has(dok.auftrag_id)) map.set(dok.auftrag_id, []);
    map.get(dok.auftrag_id).push(dok);
  }
  return map;
}

export function istPdf(dok) {
  return /\.pdf$/i.test(dok?.dateiname || dok?.dropbox_file_path || '');
}

export function darfAuftragsbestaetigungenHochladen() {
  return window.isInternal?.() === true;
}

export function darfAuftragsbestaetigungenLoeschen() {
  return window.isAdmin?.() === true;
}
