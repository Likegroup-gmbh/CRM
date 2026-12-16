// Wer den Tab Verträge der Produktion nutzen darf und was er darin sieht.
// Kunden und Gäste nie: kein Tab, keine Zeilen, kein EK, keine Dateilinks. Das gilt
// auch, wenn ihnen jemand das Recht „vertraege“ freischaltet oder der Pane direkt
// aufgerufen wird. Maßgeblich ist die Rolle, nicht die Seiten-Berechtigung.

export function vertragstabErlaubt(detail) {
  return detail?.isKunde !== true && window.isKunde?.() !== true;
}

/** EK (Vergütung netto laut Vertrag) nur mit Preis-Sicht: Team und Investoren. */
export function vertragEkSichtbar(detail) {
  return vertragstabErlaubt(detail) && window.canSeePricing?.() === true;
}
