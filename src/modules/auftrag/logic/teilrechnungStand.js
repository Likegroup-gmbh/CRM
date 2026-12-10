// teilrechnungStand.js
// Rechnungsnummer-Stand je Teilrechnung fuer die Auftragsliste. Eine Nummer
// gilt als angelegt, sobald mehr als das Vorgabe-Praefix ("RE-2026") drinsteht.

import { isBareReNrPrefix } from './PrefixedNumberSort.js';

export function hatEchteReNr(reNr) {
  const raw = (reNr == null ? '' : String(reNr)).trim();
  return raw !== '' && !isBareReNrPrefix(raw);
}

/**
 * Teilrechnungen eines Auftrags, je mit Ziel fuer das Inline-Speichern.
 * Ohne Teilrechnungen steht der Auftrag selbst als "1 von 1" (wie in Kundenrechnungen).
 * @returns {Array<{ id, entity, re_nr, re_faelligkeit, rechnung_gestellt_am, nettobetrag, ust_prozent, ust_betrag, bruttobetrag }>}
 */
export function anzeigeTeilrechnungen(auftrag) {
  const trs = auftrag?.teilrechnungen || [];
  if (trs.length > 0) {
    return trs.map(tr => ({ ...tr, entity: 'auftrag_teilrechnung' }));
  }
  if (!auftrag) return [];
  return [{
    id: auftrag.id,
    entity: 'auftrag',
    re_nr: auftrag.re_nr,
    re_faelligkeit: auftrag.re_faelligkeit,
    rechnung_gestellt_am: auftrag.rechnung_gestellt_am,
    nettobetrag: auftrag.nettobetrag,
    ust_prozent: auftrag.ust_prozent,
    ust_betrag: auftrag.ust_betrag,
    bruttobetrag: auftrag.bruttobetrag
  }];
}

export function fehlendeNummern(trs = []) {
  return trs.filter(tr => !hatEchteReNr(tr?.re_nr)).length;
}

function zahl(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

export function mwstUndBrutto(tr) {
  const netto = zahl(tr?.nettobetrag) ?? 0;
  const prozent = zahl(tr?.ust_prozent) ?? 19;
  const mwst = zahl(tr?.ust_betrag) ?? Math.round(netto * prozent) / 100;
  const brutto = zahl(tr?.bruttobetrag) ?? netto + mwst;
  return { netto, mwst, brutto };
}
