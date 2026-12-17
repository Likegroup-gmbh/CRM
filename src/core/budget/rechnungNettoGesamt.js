// Netto gesamt einer Creatorrechnung (ADR 0100): Honorar + steuerfreier Anteil
// + KSK-Selbstzahler-Aufschlag + Zusatzkosten, Brutto-Zusatzkosten voll.
// Quelle ist die generated column rechnung.netto_gesamt; die Rechnung aus den
// Einzelteilen greift nur, wenn eine Zeile ohne die Spalte geladen wurde.
// Der Restbetrag (koopFakturierung) rechnet bewusst weiter nur mit dem Honorar.

import { summeKskSelbstzahler } from './kskSelbstzahler.js';
import { istPlatzhalter } from '../../modules/kooperation/platzhalter.js';

/** Spalten, die jede Anzeige von Netto gesamt mitladen muss. */
export const RECHNUNG_NETTO_SPALTEN = 'nettobetrag, netto_gesamt, zusatzkosten';

function betrag(v) {
  return parseFloat(v) || 0;
}

export function rechnungZusatzkosten(r) {
  return betrag(r?.zusatzkosten);
}

export function rechnungNettoGesamt(r) {
  if (!r) return 0;
  if (r.netto_gesamt !== undefined && r.netto_gesamt !== null && r.netto_gesamt !== '') {
    return betrag(r.netto_gesamt);
  }
  return betrag(r.nettobetrag) + betrag(r.nettobetrag_steuerfrei) + betrag(r.ksk_betrag) + rechnungZusatzkosten(r);
}

export function sumRechnungNettoGesamt(rows) {
  return (rows || []).reduce((sum, r) => sum + rechnungNettoGesamt(r), 0);
}

/**
 * Was die Soll-Seite zum EK-Honorar dazurechnen muss, damit sie mit Netto
 * gesamt vergleichbar ist: EK-Zusatzkosten plus KSK-Selbstzahler-Aufschlag.
 * Kooperationen ohne Rechnung zaehlen mit (noch nicht gestellt).
 */
export function sollAufschlagNettoGesamt(kooperationen = []) {
  const gebucht = (kooperationen || []).filter(k => !istPlatzhalter(k));
  const zusatz = gebucht.reduce((sum, k) => sum + betrag(k?.einkaufspreis_zusatzkosten), 0);
  return zusatz + summeKskSelbstzahler(gebucht);
}
