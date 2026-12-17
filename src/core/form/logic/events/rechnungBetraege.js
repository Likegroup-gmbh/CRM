// Betragsberechnung im Rechnungsformular (Creator- und Contracting-Rechnung).
// Netto gesamt folgt derselben Formel wie die generated column
// rechnung.netto_gesamt (ADR 0100): Honorar + steuerfrei + KSK + Zusatzkosten,
// Brutto-Zusatzkosten mit dem vollen Betrag.
//
// zusatzBruttoToggle: optional, schaltet Zusatzkosten in den Brutto-Modus (durchlaufender Posten
// inkl. USt — es wird keine weitere USt auf die Zusatzkosten berechnet).
// nettoSteuerfreiInput: optional, steuerfreier Netto-Anteil (0% USt) — wird zum Brutto addiert,
// aber nie besteuert. Skonto wirkt proportional auch auf diesen Anteil.
export function berechneRechnungFromInputs({ nettoInput, nettoSteuerfreiInput, zusatzInput, kskInput, skontoToggle, ustAktivToggle, ustProzentInput, zusatzBruttoToggle, nettoGesamtInput, bruttoVorSkontoInput, skontoBetragInput, nettoNachSkontoInput, ustBetragInput, bruttoInput }) {
  const netto = parseFloat(nettoInput?.value) || 0;
  const nettoSteuerfrei = parseFloat(nettoSteuerfreiInput?.value) || 0;
  const zusatz = parseFloat(zusatzInput?.value) || 0;
  // KSK-Selbstzahler-Aufschlag: verhaelt sich wie der Nettobetrag
  // (Teil des Entgelts, USt-pflichtig, wird mitskontiert)
  const ksk = parseFloat(kskInput?.value) || 0;
  const hatSkonto = skontoToggle?.checked || false;
  const zusatzIstBrutto = zusatzBruttoToggle?.checked || false;
  const ustAktiv = ustAktivToggle ? ustAktivToggle.checked : true;
  if (!ustAktiv && ustProzentInput) ustProzentInput.value = '0';
  else if (ustAktiv && ustProzentInput && (parseFloat(ustProzentInput.value) || 0) === 0) ustProzentInput.value = '19';
  const ustProzent = ustAktiv ? (parseFloat(ustProzentInput?.value) || 0) : 0;
  const ustRate = ustProzent / 100;

  const skontoFaktor = hatSkonto ? 0.97 : 1;
  const nettoGesamt = netto + nettoSteuerfrei + ksk + zusatz;
  const skontoBetrag = hatSkonto ? nettoGesamt * 0.03 : 0;
  const nettoNachSkonto = nettoGesamt - skontoBetrag;

  // USt-Basis: Leistung + KSK, im Netto-Modus auch die Zusatzkosten.
  // Brutto-Zusatzkosten enthalten ihre USt schon und gehen unbesteuert ins Brutto.
  const taxable = netto + ksk + (zusatzIstBrutto ? 0 : zusatz);
  const unbesteuert = nettoSteuerfrei + (zusatzIstBrutto ? zusatz : 0);
  const bruttoVorSkonto = taxable * (1 + ustRate) + unbesteuert;
  const ustBetrag = taxable * skontoFaktor * ustRate;
  const brutto = (taxable + unbesteuert) * skontoFaktor + ustBetrag;

  if (nettoGesamtInput) nettoGesamtInput.value = nettoGesamt.toFixed(2);
  if (bruttoVorSkontoInput) bruttoVorSkontoInput.value = bruttoVorSkonto.toFixed(2);
  if (skontoBetragInput) skontoBetragInput.value = skontoBetrag.toFixed(2);
  if (nettoNachSkontoInput) nettoNachSkontoInput.value = nettoNachSkonto.toFixed(2);
  if (ustBetragInput) ustBetragInput.value = ustBetrag.toFixed(2);
  if (bruttoInput) bruttoInput.value = brutto.toFixed(2);
}
