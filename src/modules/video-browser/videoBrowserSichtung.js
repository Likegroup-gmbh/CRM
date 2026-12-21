// videoBrowserSichtung.js
// Sichtung im Videos-Tab (Paper 09 · Sichtung): Dateien, die der Creator im Dashboard hochgeladen hat,
// liegen "in_sichtung" und sind nur fürs Team sichtbar. In der Liste steht dann "In Sichtung" mit
// "Zurück an Creator" und "Annehmen". Rückmeldung an Creator gibt es für Kooperationen im Dashboard.
// Reine Funktionen auf den Zeilen des Baums (videoBrowserRow.buildRow), kein DOM, kein Supabase.

import { formatBytes, formatDatum } from './videoBrowserFormat.js';

export const SICHTUNG_STATUS = { key: 'sichtung', label: 'In Sichtung', tone: 'warning' };

const ART_LABEL = { video: 'Video', story: 'Story', still: 'Bild', roh: 'Rohmaterial' };

const inSichtung = (asset) => asset?.sichtung === 'in_sichtung';

function dateiVon(item) {
  const a = item.asset || {};
  return {
    type: item.type,
    id: item.id,
    asset: a,
    name: a.original_name || a.file_name || item.name,
    art: item.type === 'roh' && a.raw_cut ? 'Raw Cut' : ART_LABEL[item.type] || 'Datei',
    meta: [formatBytes(a.file_size), formatDatum(a.created_at)].filter(Boolean).join(' · ')
  };
}

/**
 * Dateien eines Content-Stücks in Sichtung: aus den Feedbackschleifen und das Rohmaterial
 * (samt Raw Cut), das der Creator diesem Stück zugeordnet hat.
 */
export function sichtungsDateien(row) {
  const out = [];
  for (const f of row?.folders || []) {
    if (f.kind === 'schleife') out.push(...f.items.filter(i => inSichtung(i.asset)));
    if (f.kind === 'raw') out.push(...f.items.filter(i => inSichtung(i.asset) && i.asset.video_id === row.id));
  }
  return out.map(dateiVon);
}

/** Rückmeldung an Creator: Kooperation im Dashboard, noch nicht freigegeben, nichts in Sichtung, schon eine Fassung. */
export function kannRueckmelden(z, { team, dashboardKoops }) {
  return !!team && !!dashboardKoops?.has(z.koop?.id) && !z.freigabe && !z.sichtung?.length && !!z.fassung;
}

export const zurueckKnopfText = (n) => (n === 1 ? '1 Datei zurück an Creator' : `${n} Dateien zurück an Creator`);

const ORDINAL = ['erste', 'zweite', 'dritte', 'vierte', 'fünfte'];

/** Hinweis unter "Überarbeitung anfordern": welche Feedbackschleife sie startet. */
export function ueberarbeitungHinweis({ bisher = 0, vereinbart = null } = {}) {
  const n = bisher + 1;
  const zustand = 'Zustand im Dashboard: Überarbeitung angefragt.';
  if (!vereinbart) return `Startet die nächste Feedbackschleife. ${zustand}`;
  if (n > vereinbart) return `Die ${vereinbart} vereinbarten Feedbackschleifen sind schon angefragt. ${zustand}`;
  return `Startet die ${ORDINAL[n - 1] || `${n}.`} von ${vereinbart} Feedbackschleifen. ${zustand}`;
}
