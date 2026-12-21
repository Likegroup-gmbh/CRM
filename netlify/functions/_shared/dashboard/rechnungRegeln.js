// _shared/dashboard/rechnungRegeln.js
// Regeln fuer Rechnungen aus dem Creator-Dashboard (PRD 3.7), ohne I/O: Datei, eingereichte Werte,
// Abgleich mit dem Vertrag, Faelligkeit und Betraege.
// Die Anzeige im Dashboard (src/modules/creator-dashboard/dashboardRechnungenModell.js) muss gleich rechnen,
// die Betraege dem Rechnungsformular folgen (src/core/form/logic/events/rechnungBetraege.js).

const { AblageFehler } = require('../ablage/http');

const MAX_BYTES = 10 * 1024 * 1024;
const SKONTO_WERKTAGE = 7;
const SKONTO_SATZ = 0.03;

function pruefePdf(fileName, fileSize) {
  const name = String(fileName || '').trim();
  const groesse = Number(fileSize);
  if (!/\.pdf$/i.test(name)) throw new AblageFehler(400, 'Bitte lade deine Rechnung als PDF hoch.', 'bad_type');
  if (!(groesse > 0)) throw new AblageFehler(400, 'Die Datei ist leer.', 'empty');
  if (groesse > MAX_BYTES) throw new AblageFehler(413, 'Die Datei ist zu groß (max. 10 MB).', 'too_large');
  return { name, groesse };
}

// Wie das Rechnungsformular im CRM (toFixed), damit dieselbe Rechnung dieselben Cents hat
const runden = (n) => Number(n.toFixed(2));

function isoTag(d) {
  return d.toISOString().slice(0, 10);
}

/**
 * Faellig am: Rechnungsdatum plus Zahlungsziel aus dem Vertrag; gewaehrt der Creator Skonto,
 * 7 Werktage (Mo–Fr). Ohne Zahlungsziel und ohne Skonto: null.
 */
function faelligAm(rechnungsdatum, { tage, skonto }) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(rechnungsdatum || ''));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (skonto) {
    let rest = SKONTO_WERKTAGE;
    while (rest > 0) {
      d.setUTCDate(d.getUTCDate() + 1);
      const wt = d.getUTCDay();
      if (wt !== 0 && wt !== 6) rest -= 1;
    }
    return isoTag(d);
  }
  if (!(Number(tage) > 0)) return null;
  d.setUTCDate(d.getUTCDate() + Number(tage));
  return isoTag(d);
}

/** Betraege wie im Rechnungsformular: Zusatzkosten netto, ohne KSK und steuerfreien Anteil. */
function betraege({ nettobetrag, zusatzkosten, ust_prozent, skonto }) {
  const netto = Number(nettobetrag) || 0;
  const zusatz = Number(zusatzkosten) || 0;
  const rate = (Number(ust_prozent) || 0) / 100;
  const faktor = skonto ? 0.97 : 1;
  const nettoGesamt = netto + zusatz;
  const skontoBetrag = skonto ? nettoGesamt * SKONTO_SATZ : 0;
  const ustBetrag = nettoGesamt * faktor * rate;
  return {
    nettobetrag: runden(netto),
    zusatzkosten: runden(zusatz),
    zusatzkosten_brutto: false,
    ust_prozent: Number(ust_prozent) || 0,
    ust_betrag: runden(ustBetrag),
    bruttobetrag: runden(nettoGesamt * faktor + ustBetrag),
    skonto: !!skonto,
    skonto_betrag: runden(skontoBetrag),
    brutto_vor_skonto: runden(nettoGesamt * (1 + rate)),
    netto_nach_skonto: runden(nettoGesamt - skontoBetrag),
  };
}

/** Liky-Felder (normalizeExtractFields) -> Werte, wie der Creator sie prueft. */
function werteAusGelesen(felder = {}) {
  const v = (k) => felder[k]?.value ?? null;
  const ausgewiesen = v('ust_ausgewiesen');
  return {
    rechnungsnummer: v('rechnungsnummer'),
    rechnungsdatum: v('gestellt_am'),
    nettobetrag: v('nettobetrag'),
    ust_prozent: ausgewiesen === false ? 0 : v('ust_prozent'),
    zusatzkosten: v('zusatzkosten') ?? 0,
    skonto: Number(v('skonto_prozent')) > 0,
    po_nummer: v('po_nummer'),
    marke_genannt: v('marke_genannt'),
  };
}

const KORRIGIERBAR = ['rechnungsnummer', 'rechnungsdatum', 'nettobetrag', 'ust_prozent', 'zusatzkosten', 'skonto', 'po_nummer'];

function zahl(wert, { pflicht, feld }) {
  if (wert === null || wert === undefined || wert === '') {
    if (pflicht) throw new AblageFehler(400, `${feld} fehlt.`, 'werte');
    return null;
  }
  const n = Number(wert);
  if (!Number.isFinite(n) || n < 0) throw new AblageFehler(400, `${feld} ist keine gültige Zahl.`, 'werte');
  return runden(n);
}

/** Vom Creator eingereichte Werte pruefen. Nummer, Datum, Nettobetrag und USt sind Pflicht. */
function pruefeWerte(w = {}) {
  const nummer = String(w.rechnungsnummer ?? '').trim().slice(0, 100);
  if (!nummer) throw new AblageFehler(400, 'Rechnungsnummer fehlt.', 'werte');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(w.rechnungsdatum ?? ''))) throw new AblageFehler(400, 'Rechnungsdatum fehlt.', 'werte');
  const netto = zahl(w.nettobetrag, { pflicht: true, feld: 'Nettobetrag' });
  if (!(netto > 0)) throw new AblageFehler(400, 'Nettobetrag fehlt.', 'werte');
  const ust = zahl(w.ust_prozent, { pflicht: true, feld: 'Umsatzsteuer' });
  if (ust > 100) throw new AblageFehler(400, 'Umsatzsteuer ist keine gültige Zahl.', 'werte');
  return {
    rechnungsnummer: nummer,
    rechnungsdatum: w.rechnungsdatum,
    nettobetrag: netto,
    ust_prozent: ust,
    zusatzkosten: zahl(w.zusatzkosten, { pflicht: false, feld: 'Zusatzkosten' }) ?? 0,
    skonto: w.skonto === true,
    po_nummer: String(w.po_nummer ?? '').trim().slice(0, 100) || null,
  };
}

/** Welche Werte weichen von dem ab, was Liky gelesen hat? */
function korrigiert(werte, gelesen) {
  if (!gelesen) return [];
  return KORRIGIERBAR.filter((k) => String(werte[k] ?? '') !== String(gelesen[k] ?? ''));
}

const ohneLeerzeichen = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase();

/** Abgleich mit dem Vertrag: Vergütung, PO-Nummer, Brand. null = nichts zu vergleichen. */
function abgleich(werte, gelesen, erwartet = {}) {
  const verguetung = erwartet.verguetungNetto;
  const netto = verguetung === null || verguetung === undefined || !(Number(werte.nettobetrag) > 0)
    ? null
    : (Math.abs(Number(werte.nettobetrag) - Number(verguetung)) < 0.005 ? 'passt' : 'abweichend');
  let po = null;
  if (erwartet.po) {
    if (!werte.po_nummer) po = 'fehlt';
    else po = ohneLeerzeichen(werte.po_nummer) === ohneLeerzeichen(erwartet.po) ? 'passt' : 'abweichend';
  }
  // Ohne Liky-Ergebnis weiss niemand, ob die Brand auf der PDF steht
  const marke = erwartet.brand && gelesen ? (gelesen.marke_genannt === true ? 'gefunden' : 'fehlt') : null;
  return { netto, po, marke };
}

module.exports = {
  MAX_BYTES, pruefePdf, faelligAm, betraege, werteAusGelesen, pruefeWerte, korrigiert, abgleich, KORRIGIERBAR,
};
