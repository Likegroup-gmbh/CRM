// uploadFormat.js
// Texte im Upload-Drawer: Größe, Datum, Dauer, Restzeit, Dateiname eines Assets.

import { getAssetDisplayLabel } from '../../../core/externalAssets.js';
import { FINAL_VARIANTS } from '../../../core/VideoUploadUtils.js';

const dezimal = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function groesseText(bytes) {
  if (!bytes) return '';
  const mb = bytes / 1024 / 1024;
  if (mb >= 1024) return `${dezimal(mb / 1024)} GB`;
  if (mb >= 100) return `${Math.round(mb)} MB`;
  return `${dezimal(mb)} MB`;
}

export function datumText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE');
}

export function dauerText(sek) {
  if (!Number.isFinite(sek) || sek <= 0) return '';
  const s = Math.round(sek);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function restzeitText(sek) {
  if (!Number.isFinite(sek) || sek <= 0) return '';
  if (sek < 60) return `noch ca. ${Math.max(5, Math.round(sek / 5) * 5)} s`;
  return `noch ca. ${Math.round(sek / 60)} min`;
}

export const anzahl = (n, eins, mehr) => `${n} ${n === 1 ? eins : mehr}`;

export const metaText = (...teile) => teile.filter(Boolean).join(' · ');

/** Anzeigename: Titel aus dem Original-Dateinamen, sonst Variante bzw. Dateiname. */
export function assetName(asset) {
  return asset?.titel || getAssetDisplayLabel(asset);
}

/** Nächstes Finale-Format zum Seitenverhältnis eines Videos, null ohne Maße. */
export function naechstesFormat(breite, hoehe) {
  if (!breite || !hoehe) return null;
  const r = breite / hoehe;
  const verhaeltnis = (v) => { const [b, h] = v.split(':').map(Number); return b / h; };
  return FINAL_VARIANTS.reduce((best, v) => (
    Math.abs(verhaeltnis(v) - r) < Math.abs(verhaeltnis(best) - r) ? v : best
  ), FINAL_VARIANTS[0]);
}

export const rundeKurz = (n) => `FS ${n}`;
