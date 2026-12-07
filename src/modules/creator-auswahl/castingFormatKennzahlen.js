// castingFormatKennzahlen.js
// Kennzahlen einer Formatzeile: Preis aus dem Freitextfeld, Prognose-CPM,
// Link-CTR. Reine Funktionen ohne DOM.

import { parseCompactNumber } from '../../core/format/compactNumber.js';
import { STORY_STATUS_ERHALTEN, storyStatus } from './castingFormate.js';

const SPANNE = /\d\s*(?:-|–|bis|\/)\s*\d/i;
const TAUSENDER = /^\d{1,3}(?:\.\d{3})+$/;

/**
 * Preisfelder sind Freitext: "1.733", "1.733,50", "250 €" oder "250-300".
 * Eine Spanne ist kein Preis, mit dem sich rechnen laesst, und ergibt null.
 */
export function parsePreis(raw) {
  if (raw == null) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : null;
  const text = String(raw).replace(/€|eur/gi, '').replace(/\s+/g, ' ').trim();
  if (!text || SPANNE.test(text)) return null;

  const kompakt = text.replace(/\s/g, '');
  let zahl;
  if (kompakt.includes(',')) zahl = Number(kompakt.replace(/\./g, '').replace(',', '.'));
  else if (TAUSENDER.test(kompakt)) zahl = Number(kompakt.replace(/\./g, ''));
  else zahl = Number(kompakt);

  return Number.isFinite(zahl) && zahl > 0 ? Math.round(zahl * 100) / 100 : null;
}

const positiv = (n) => n != null && n !== '' && Number.isFinite(Number(n)) && Number(n) > 0;

/** Preis je 1.000 Views, auf Cent gerundet */
export function prognoseCpm(preis, views) {
  if (!positiv(preis) || !positiv(views)) return null;
  return Math.round((Number(preis) / Number(views)) * 1000 * 100) / 100;
}

/** Link-Klicks je Reichweite in Prozent, zwei Nachkommastellen */
export function linkCtr(klicks, reichweite) {
  if (klicks == null || klicks === '' || !Number.isFinite(Number(klicks)) || !positiv(reichweite)) return null;
  return Math.round((Number(klicks) / Number(reichweite)) * 100 * 100) / 100;
}

/**
 * Story-Reichweite. Bei Instagram gilt bis zum ersten Eintrag das alte Freitextfeld
 * reichweite_story ("10K") als Wert.
 */
export function storyReichweite(item, format) {
  const wert = item?.[format.reichweite];
  if (wert != null) return Number(wert);
  if (format.key === 'ig_story') return parseCompactNumber(item?.reichweite_story);
  return null;
}

/** Ein fehlender Story-Wert heisst "Fehlt", solange die Insights nicht da sind. */
export function storyWertFehlt(item, format, wert) {
  return !!format.story && wert == null && storyStatus(item, format) !== STORY_STATUS_ERHALTEN;
}

/**
 * Alle Werte einer Formatzeile.
 * @returns {{views12: number|null, views30: number|null, preis: number|null, preisText: string,
 *   cpm12: number|null, cpm30: number|null, klicks: number|null, ctr: number|null}}
 */
export function formatWerte(item, format) {
  const preisText = format.preis ? String(item?.[format.preis] ?? '').trim() : '';
  const preis = parsePreis(preisText);
  if (format.story) {
    const reichweite = storyReichweite(item, format);
    const klicksRaw = item?.[format.klicks];
    const klicks = klicksRaw == null ? null : Number(klicksRaw);
    return {
      views12: reichweite, views30: null, preis, preisText,
      cpm12: prognoseCpm(preis, reichweite), cpm30: null,
      klicks, ctr: linkCtr(klicks, reichweite)
    };
  }
  const views12 = format.views12 ? item?.[format.views12] ?? null : null;
  const views30 = format.views30 ? item?.[format.views30] ?? null : null;
  return {
    views12, views30, preis, preisText,
    cpm12: prognoseCpm(preis, views12), cpm30: prognoseCpm(preis, views30),
    klicks: null, ctr: null
  };
}

export function formatEuro(n) {
  return `${Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

export function formatProzent(n) {
  return `${Number(n).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}
