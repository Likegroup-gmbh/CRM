// rechnungPruefungModell.js
// Inhalt des Drawers „Rechnung prüfen“ (Paper Pc15 · Rechnung prüfen) ohne DOM und I/O:
// Zeilen mit Abgleich, Gründe fürs Zurückweisen (vorausgewählt aus dem Abgleich) und die Spalten,
// die Bestätigen und Zurückweisen schreiben. Die Werte stehen in rechnung.eingereicht_werte
// (netlify/functions/_shared/dashboard/rechnungEinreichen.js).

import { formatDateDe as datum } from '../../core/calendarDates.js';
import { formatRechnungCurrency as euro } from './rechnungZellen.js';

const FELD_LABEL = {
  rechnungsnummer: 'Rechnungsnummer', rechnungsdatum: 'Rechnungsdatum', nettobetrag: 'Nettobetrag',
  ust_prozent: 'Umsatzsteuer', zusatzkosten: 'Zusatzkosten', skonto: 'Skonto', po_nummer: 'PO-Nummer'
};

const liste = (teile) => (teile.length > 1 ? `${teile.slice(0, -1).join(', ')} und ${teile.at(-1)}` : teile[0] || '');

/** „Von Liky gelesen, Julia hat nichts korrigiert“ */
export function herkunftText(w, vorname = 'Der Creator') {
  if (!w?.gelesen) return `Liky konnte die Rechnung nicht lesen, ${vorname} hat die Angaben selbst eingetragen`;
  const k = (w.korrigiert || []).map(f => FELD_LABEL[f]).filter(Boolean);
  return k.length
    ? `Von Liky gelesen, ${vorname} hat ${liste(k)} korrigiert`
    : `Von Liky gelesen, ${vorname} hat nichts korrigiert`;
}

function ustText(p) {
  return Number(p) > 0 ? `${String(p).replace('.', ',')} %` : 'Keine, Hinweis nach § 19 UStG';
}

function zusatzText(w) {
  const teile = [];
  if (Number(w.zusatzkosten) > 0) teile.push(`${euro(w.zusatzkosten)} Zusatzkosten`);
  if (w.skonto) teile.push('3 % Skonto');
  return teile.join(' · ');
}

/** Zeilen: { label, wert, hinweis, ok } — ok=false wird gelb markiert. */
export function pruefZeilen(w = {}) {
  const a = w.abgleich || {};
  const e = w.erwartet || {};
  const zeilen = [{ label: 'Rechnungsnummer', wert: w.rechnungsnummer || '-', ok: true }];

  let nettoHinweis = null;
  if (a.netto === 'passt') nettoHinweis = 'Passt zur Vergütung im Vertrag';
  else if (a.netto === 'abweichend') {
    nettoHinweis = e.verguetungNetto != null ? `Im Vertrag stehen ${euro(e.verguetungNetto)}` : 'Weicht von der Vergütung im Vertrag ab';
  }
  zeilen.push({ label: 'Nettobetrag', wert: euro(w.nettobetrag), hinweis: nettoHinweis, ok: a.netto !== 'abweichend' });
  zeilen.push({ label: 'Umsatzsteuer', wert: ustText(w.ust_prozent), ok: true });

  let poHinweis = null;
  if (a.po === 'abweichend') poHinweis = `Im Vertrag steht ${e.po || 'eine andere PO-Nummer'}`;
  zeilen.push({ label: 'PO-Nummer', wert: w.po_nummer || 'Nicht angegeben', hinweis: poHinweis, ok: !a.po || a.po === 'passt' });

  if (a.marke) zeilen.push({ label: 'Brand', wert: a.marke === 'gefunden' ? 'Genannt' : 'Nicht gefunden', ok: a.marke === 'gefunden' });

  const zusatz = zusatzText(w);
  if (zusatz) zeilen.push({ label: 'Zusatzkosten und Skonto', wert: zusatz, ok: true });
  return zeilen;
}

/** Gründe fürs Zurückweisen; vorausgewählt, was der Abgleich bemängelt. */
export function zurueckweisGruende(w = {}) {
  const a = w.abgleich || {};
  const brand = w.erwartet?.brand;
  const gruende = [];
  if (brand) gruende.push({ id: 'brand', text: `Brand „${brand}“ fehlt`, gewaehlt: a.marke === 'fehlt' });
  gruende.push({ id: 'po', text: 'PO-Nummer fehlt oder falsch', gewaehlt: a.po === 'fehlt' || a.po === 'abweichend' });
  gruende.push({ id: 'steuer', text: 'Steuernummer oder USt-ID fehlt', gewaehlt: false });
  return gruende;
}

/** Text, den der Creator unter der Rechnung sieht. */
export function grundText(gewaehlt = [], hinweis = '') {
  return [...gewaehlt, String(hinweis || '').trim()].filter(Boolean).join(' · ');
}

export function zurueckweisenKnopf(anzahlGruende) {
  if (anzahlGruende === 0) return 'Zurückweisen';
  return `Zurückweisen mit ${anzahlGruende} ${anzahlGruende === 1 ? 'Grund' : 'Gründen'}`;
}

/** „RE-2026-015 · Julia Lass · Fällig am 07.01.2027“ */
export function untertitel(row) {
  const name = [row.creator?.vorname, row.creator?.nachname].filter(Boolean).join(' ');
  const faellig = row.zahlungsziel ? `Fällig am ${datum(row.zahlungsziel)}` : null;
  return [row.rechnung_nr, name, faellig].filter(Boolean).join(' · ');
}

/** Bestätigen: Beträge aus der Einreichung in die Spalten, Rechnung ist ab jetzt gestellt. */
export function bestaetigenSpalten(row, { benutzerId, land, videoanzahl }, jetzt = new Date()) {
  const w = row.eingereicht_werte || {};
  if (!w.betraege || !w.rechnungsdatum) throw new Error('Die eingereichten Beträge fehlen.');
  return {
    ...w.betraege,
    gestellt_am: w.rechnungsdatum,
    status: 'Offen',
    ...(row.land ? {} : { land: land || null }),
    ...(row.videoanzahl ? {} : { videoanzahl: videoanzahl || null }),
    bestaetigt_am: jetzt.toISOString(),
    bestaetigt_von: benutzerId || null
  };
}

export function zurueckweisenSpalten(grund, benutzerId, jetzt = new Date()) {
  return {
    status: 'Zurückgewiesen',
    zurueckgewiesen_grund: grund,
    zurueckgewiesen_am: jetzt.toISOString(),
    zurueckgewiesen_von: benutzerId || null
  };
}
