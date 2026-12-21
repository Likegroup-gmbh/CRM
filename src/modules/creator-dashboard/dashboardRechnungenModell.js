// dashboardRechnungenModell.js
// Rechnungen im Dashboard (Paper 07 · Rechnungen) ohne DOM: Zustände der Liste, Sperrgrund,
// Fälligkeit, Abgleich mit dem Vertrag und die Zeilen „Erkannte Angaben“ nach dem Lesen.
// faelligAm und abgleich rechnen wie netlify/functions/_shared/dashboard/rechnungRegeln.js.

import { formatEuro } from '../../core/format.js';
import { datumKurz } from './dashboardUebersicht.js';

export const MAX_PDF = 10 * 1024 * 1024;
const SKONTO_WERKTAGE = 7;

export const ZUSTAND = {
  pruefung: { text: 'Zur Prüfung', ton: 'info' },
  zurueckgewiesen: { text: 'Zurückgewiesen', ton: 'fehler' },
  angenommen: { text: 'Angenommen', ton: 'erfolg' },
  bezahlt: { text: 'Bezahlt', ton: 'erfolg' },
};

export const SPERRE = {
  vertrag_pruefung: {
    titel: 'Dein Vertrag wird noch geprüft',
    text: 'Sobald er bestätigt ist, kannst du hier deine Rechnung hochladen.',
    knopf: 'Zum Vertrag', tab: 'vertrag',
  },
  vertrag: {
    titel: 'Dein Vertrag ist noch nicht unterschrieben',
    text: 'Sobald er unterschrieben ist, kannst du hier deine Rechnung hochladen.',
    knopf: 'Zum Vertrag', tab: 'vertrag',
  },
  anlieferung: {
    titel: 'Lade zuerst ein Video hoch',
    text: 'Eine Rechnung geht erst, wenn an mindestens einem Content-Stück eine Datei liegt.',
    knopf: 'Zu den Videos', tab: 'videos',
  },
};

export function pruefePdf(file) {
  if (!/\.pdf$/i.test(file?.name || '')) return 'Bitte lade deine Rechnung als PDF hoch.';
  if (!(file.size > 0)) return 'Die Datei ist leer.';
  if (file.size > MAX_PDF) return 'Die Datei ist zu groß (max. 10 MB).';
  return null;
}

export function dateiGroesse(bytes) {
  const kb = Math.max(1, Math.round((Number(bytes) || 0) / 1024));
  return kb >= 1024 ? `PDF · ${(kb / 1024).toFixed(1).replace('.', ',')} MB` : `PDF · ${kb} KB`;
}

/** Rechnungsdatum plus Zahlungsziel; mit Skonto 7 Werktage (Mo–Fr). */
export function faelligAm(rechnungsdatum, { tage, skonto }) {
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
    return d.toISOString().slice(0, 10);
  }
  if (!(Number(tage) > 0)) return null;
  d.setUTCDate(d.getUTCDate() + Number(tage));
  return d.toISOString().slice(0, 10);
}

/** { titel, text } für den Kasten Fälligkeit, null ohne Zahlungsziel. */
export function faelligkeit(werte, tage) {
  const am = faelligAm(werte.rechnungsdatum, { tage, skonto: werte.skonto });
  if (!am) return null;
  return {
    am,
    titel: `Fällig am ${datumKurz(am)}`,
    text: werte.skonto
      ? `${SKONTO_WERKTAGE} Werktage nach Rechnungsdatum, mit 3 % Skonto`
      : `${tage} Tage nach Rechnungsdatum, ohne Skonto`,
  };
}

const ohneLeerzeichen = (s) => String(s ?? '').replace(/\s+/g, '').toLowerCase();

export function abgleich(werte, gelesen, erwartet = {}) {
  const verguetung = erwartet.verguetungNetto;
  const netto = verguetung === null || verguetung === undefined || !(Number(werte.nettobetrag) > 0)
    ? null
    : (Math.abs(Number(werte.nettobetrag) - Number(verguetung)) < 0.005 ? 'passt' : 'abweichend');
  let po = null;
  if (erwartet.po) {
    if (!werte.po_nummer) po = 'fehlt';
    else po = ohneLeerzeichen(werte.po_nummer) === ohneLeerzeichen(erwartet.po) ? 'passt' : 'abweichend';
  }
  const marke = erwartet.brand && gelesen ? (gelesen.marke_genannt === true ? 'gefunden' : 'fehlt') : null;
  return { netto, po, marke };
}

/** Pflicht fürs Einreichen: Nummer, Datum, Nettobetrag und Umsatzsteuer. */
export function vollstaendig(w) {
  return Boolean(String(w.rechnungsnummer ?? '').trim())
    && /^\d{4}-\d{2}-\d{2}$/.test(String(w.rechnungsdatum ?? ''))
    && Number(w.nettobetrag) > 0
    && w.ust_prozent !== null && w.ust_prozent !== undefined && w.ust_prozent !== ''
    && Number(w.ust_prozent) >= 0 && Number(w.ust_prozent) <= 100;
}

/** "1.234,50" oder "1234.5" → 1234.5; leer → null. */
export function betragLesen(text) {
  const s = String(text ?? '').replace(/[€\s]/g, '');
  if (!s) return null;
  const normal = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(normal);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

function ustText(p) {
  if (p === null || p === undefined || p === '') return null;
  return Number(p) === 0 ? 'Keine, Hinweis nach § 19 UStG' : `${String(p).replace('.', ',')} %`;
}

function zusatzText(w) {
  const zusatz = Number(w.zusatzkosten) || 0;
  const teile = [zusatz > 0 ? `${formatEuro(zusatz)} Zusatzkosten` : null, w.skonto ? '3 % Skonto' : null].filter(Boolean);
  return teile.length ? teile.join(' · ') : 'Keine';
}

const fehltAufPdf = (wert) => `„${wert}“ muss auf der Rechnung stehen. Ergänz sie in deiner Rechnung und lade die PDF neu hoch.`;

/**
 * Zeilen „Erkannte Angaben“. ton: ok | warnung; aktion: korrigieren | neue_pdf | null.
 * Was falsch auf der PDF steht (PO-Nummer, Brand), lässt sich nur mit einer neuen PDF ändern.
 */
export function angabenZeilen(werte, gelesen, erwartet = {}) {
  const a = abgleich(werte, gelesen, erwartet);
  const leer = (v) => v === null || v === undefined || v === '';
  const feld = (key, label, wert, extra = {}) => ({
    key, label, wert: leer(wert) ? 'Nicht gelesen' : wert, ton: leer(wert) ? 'warnung' : 'ok', aktion: 'korrigieren', ...extra,
  });
  const zeilen = [
    feld('rechnungsnummer', 'Rechnungsnummer', werte.rechnungsnummer),
    feld('rechnungsdatum', 'Rechnungsdatum', werte.rechnungsdatum ? datumKurz(werte.rechnungsdatum) : null),
    feld('nettobetrag', 'Nettobetrag', Number(werte.nettobetrag) > 0 ? formatEuro(werte.nettobetrag) : null, {
      hinweis: a.netto === 'passt' ? 'Passt zur Vergütung im Vertrag'
        : a.netto === 'abweichend' ? `Im Vertrag stehen ${formatEuro(erwartet.verguetungNetto)}.` : null,
      hinweisTon: a.netto === 'abweichend' ? 'warnung' : null,
    }),
    feld('ust_prozent', 'Umsatzsteuer', ustText(werte.ust_prozent)),
  ];
  if (erwartet.po || werte.po_nummer) {
    const falsch = a.po === 'fehlt' || a.po === 'abweichend';
    zeilen.push({
      key: 'po_nummer', label: 'PO-Nummer',
      wert: werte.po_nummer || 'Nicht gefunden',
      ton: falsch ? 'warnung' : 'ok',
      hinweis: a.po === 'passt' ? 'Stimmt mit dem Vertrag überein' : falsch ? fehltAufPdf(erwartet.po) : null,
      hinweisTon: falsch ? 'warnung' : null,
      aktion: falsch ? 'neue_pdf' : null,
    });
  }
  if (a.marke) {
    const fehlt = a.marke === 'fehlt';
    zeilen.push({
      key: 'marke', label: 'Brand',
      wert: fehlt ? 'Nicht gefunden' : erwartet.brand,
      ton: fehlt ? 'warnung' : 'ok',
      hinweis: fehlt ? fehltAufPdf(erwartet.brand) : null,
      hinweisTon: fehlt ? 'warnung' : null,
      aktion: fehlt ? 'neue_pdf' : null,
    });
  }
  zeilen.push(feld('zusatz', 'Zusatzkosten und Skonto', zusatzText(werte)));
  return zeilen;
}

/** Gelber Hinweis über den Angaben; null, wenn alles passt. */
export function leseHinweis(zeilen, likyFehler) {
  if (likyFehler) return 'Liky konnte deine Rechnung nicht lesen. Trag die Angaben bitte selbst ein.';
  const offen = zeilen.filter((z) => z.ton === 'warnung').length;
  if (!offen) return null;
  // Wie in Paper: gezählt werden alle Zeilen, „fehlt“ sind die gelben
  const fehlt = offen === 1 ? 'eine fehlt' : `${offen} fehlen`;
  return `Liky hat ${zeilen.length} Angaben gelesen, ${fehlt}. Prüf kurz und korrigier nur, was nicht stimmt.`;
}
