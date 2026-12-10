// auswertungRolle.js
// Wer die Auswertung wie sieht. Das Team (Admin, Mitarbeiter) liest live, erfasst und ruft ab.
// Der Kunde liest denselben Report, aber nur bestätigte Posts (RLS 20270112) und ohne Erfassen,
// Abrufen, Spiegeln anlegen und Freigabe. Das Report-PDF exportiert er wie das Team (ADR 0096).
// Ist-CPM und Kostenkachel sieht er auch: sie rechnen mit dem VK, seinem eigenen Preis (ADR 0097).

/** Team: erfasst, ruft ab, spiegelt, teilt, exportiert. */
export const zeigtAuswertung = () => window.isAdmin?.() === true || window.isMitarbeiter?.() === true;

/**
 * Report lesen: das Team und der Kunde. isKunde() zählt Gäste (Freigabelink) mit, sie lesen
 * kooperation_post aber nie (RLS), also bleiben sie beim Platzhalter.
 */
export const darfAuswertungLesen = () => zeigtAuswertung()
  || (window.isKunde?.() === true && window.isGast?.() !== true);

export const darfErfassen = () => zeigtAuswertung() && window.isInvestor?.() !== true;

/**
 * Ist-CPM und „Kosten pro 1.000 Aufrufe“. Beide rechnen nur mit dem VK (verkaufspreis_netto), den der
 * Kunde in der Kooperationstabelle ohnehin sieht: Preis-Sicht (Team, Investor) und Kunde ja, Gast nie.
 */
export const darfKostenSehen = () => window.canSeePricing?.() === true || darfAuswertungLesen();
