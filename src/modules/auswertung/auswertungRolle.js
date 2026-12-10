// auswertungRolle.js
// Wer die Auswertung wie sieht. Das Team (Admin, Mitarbeiter) liest live, erfasst und ruft ab.
// Der Kunde liest denselben Report, aber nur bestätigte Posts (RLS 20270112) und ohne Erfassen,
// Abrufen, Spiegeln und Freigabe. Das Report-PDF exportiert er wie das Team (ADR 0096). Die Preis-Sicht
// (Ist-CPM) hängt allein an canSeePricing.

/** Team: erfasst, ruft ab, spiegelt, teilt, exportiert. */
export const zeigtAuswertung = () => window.isAdmin?.() === true || window.isMitarbeiter?.() === true;

/**
 * Report lesen: das Team und der Kunde. isKunde() zählt Gäste (Freigabelink) mit, sie lesen
 * kooperation_post aber nie (RLS), also bleiben sie beim Platzhalter.
 */
export const darfAuswertungLesen = () => zeigtAuswertung()
  || (window.isKunde?.() === true && window.isGast?.() !== true);

export const darfErfassen = () => zeigtAuswertung() && window.isInvestor?.() !== true;

/** Karte „Kosten pro 1.000 Aufrufe“. Dieselbe Preis-Sicht wie Budget: intern und Investor ja, Kunde und Gast nie. */
export const darfKostenSehen = () => window.canSeePricing?.() === true;
