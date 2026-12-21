// rechnungenKennzahlen.js
// Die vier Blöcke über der Rechnungstabelle der Produktion (Paper „13 · Rechnungen ·
// Kacheln Entwurf B“): Creator-Kosten, gestellt, bezahlt, unbezahlt. Rechnet über alle
// Rechnungen der Sicht, Status-Tab und Filter ändern die Blöcke nicht.
// Die Beträge kommen aus summarizeRechnungRows, damit sie zur Rechnungsliste passen.

import { renderKennzahlGruppen } from '../../core/components/KennzahlGruppen.js';
import { formatEuro } from '../../core/format.js';
import { isReFaelligkeitOverdue } from '../auftrag/logic/PaymentRowStatus.js';
import { hatGestelltAm, summarizeRechnungRows } from '../rechnung/invoiceCardTotals.js';
import { istEingereicht } from '../rechnung/rechnungStatus.js';

const FARBE = {
  bezahlt: 'var(--green-500)', bezahltWert: 'var(--green-700)',
  unbezahlt: 'var(--amber-400)', unbezahltWert: 'var(--amber-700)',
  rest: 'var(--gray-200)', restWert: 'var(--gray-900)',
  gestellt: 'var(--blue-500)', gestelltWert: 'var(--blue-700)', gestelltRest: 'var(--blue-200)',
  ueberfaellig: 'var(--red-500)', ueberfaelligWert: 'var(--red-600)'
};

const plus = (n) => Math.max(0, Number(n) || 0);
const prozent = (teil, basis) => (basis > 0 ? Math.round((teil / basis) * 100) : 0);
const anteil = (teil, basis) => (basis > 0 ? (teil / basis) * 100 : 0);
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

function istUeberfaellig(row) {
  return row.status !== 'Bezahlt' && hatGestelltAm(row) && isReFaelligkeitOverdue(row.zahlungsziel);
}

/** Alle Zahlen der Blöcke, ohne HTML. */
export function rechnungenZahlen(rows, creatorKosten) {
  const liste = rows || [];
  // Eingereichte Rechnungen haben bis zur Bestätigung keine Beträge und zählen noch nicht
  const bestaetigt = liste.filter(r => !istEingereicht(r));
  const s = summarizeRechnungRows(liste);
  const kosten = plus(creatorKosten);
  const gestellt = plus(s.gestellt_netto);
  const bezahlt = plus(s.bezahlt_netto);
  const offen = plus(s.offen_netto);
  const ueberfaellig = Math.min(plus(s.ueberfaellig_netto), offen);
  return {
    kosten,
    gestellt,
    gestelltUst: plus(s.gestellt_ust),
    bezahlt,
    offen,
    nichtGestellt: plus(kosten - gestellt),
    ueberfaellig,
    nochNichtFaellig: plus(offen - ueberfaellig),
    anzahl: bestaetigt.length,
    anzahlBezahlt: bestaetigt.filter(r => r.status === 'Bezahlt').length,
    anzahlUeberfaellig: bestaetigt.filter(istUeberfaellig).length
  };
}

const HINWEIS = {
  nichtGestellt: { formula: 'Netto Creator Kosten − gestellt', hint: 'Kosten der Kooperationen, für die noch keine Rechnung mit Gestellt-Datum vorliegt' },
  ust: { formula: 'Σ MwSt der gestellten Rechnungen', hint: 'Rechnungen mit Gestellt-Datum' },
  bezahlt: { formula: 'Rechnungen mit Status Bezahlt / alle Rechnungen', hint: 'Anzahl, nicht Betrag' },
  ueberfaellig: { formula: 'gestellt, nicht bezahlt, Zahlungsziel vor heute', hint: 'Teil von unbezahlt' }
};

function kostenGruppe(z) {
  const basis = z.bezahlt + z.offen + z.nichtGestellt;
  return {
    key: 'kosten',
    titel: 'Netto Creator Kosten',
    status: { text: anzahl(z.anzahl, 'Rechnung', 'Rechnungen'), ton: 'neutral' },
    haupt: {
      wert: formatEuro(z.kosten),
      sub: 'Summe aller Kooperationen inkl. Zusatzkosten',
      balken: {
        segmente: [
          { farbe: FARBE.bezahlt, anteil: anteil(z.bezahlt, basis) },
          { farbe: FARBE.unbezahlt, anteil: anteil(z.offen, basis) }
        ],
        legende: [
          { farbe: FARBE.bezahlt, wert: `${prozent(z.bezahlt, basis)} %`, wertFarbe: FARBE.bezahltWert, text: 'bezahlt' },
          { farbe: FARBE.unbezahlt, wert: `${prozent(z.offen, basis)} %`, wertFarbe: FARBE.unbezahltWert, text: 'unbezahlt' },
          { farbe: FARBE.rest, wert: `${prozent(z.nichtGestellt, basis)} %`, wertFarbe: FARBE.restWert, text: 'offen' }
        ]
      }
    },
    neben: [{ label: 'Noch nicht gestellt', hint: HINWEIS.nichtGestellt, wert: formatEuro(z.nichtGestellt) }]
  };
}

function gestelltGruppe(z) {
  const basis = z.gestellt + z.nichtGestellt;
  return {
    key: 'gestellt',
    titel: 'Netto Creator Kosten gestellt',
    status: { text: `${prozent(z.gestellt, basis)} % gestellt`, ton: 'info' },
    haupt: {
      wert: formatEuro(z.gestellt),
      sub: `von ${formatEuro(z.kosten)} Creator Kosten`,
      balken: {
        segmente: [
          { farbe: FARBE.gestellt, anteil: anteil(z.gestellt, basis) },
          { farbe: FARBE.gestelltRest, anteil: anteil(z.nichtGestellt, basis) }
        ],
        legende: [
          { farbe: FARBE.gestellt, wert: formatEuro(z.gestellt), wertFarbe: FARBE.gestelltWert, text: 'gestellt' },
          { farbe: FARBE.gestelltRest, wert: formatEuro(z.nichtGestellt), wertFarbe: FARBE.restWert, text: 'offen' }
        ]
      }
    },
    neben: [{ label: 'Abzuführende MwSt', hint: HINWEIS.ust, wert: formatEuro(z.gestelltUst) }]
  };
}

function bezahltGruppe(z) {
  return {
    key: 'bezahlt',
    titel: 'Netto Creator Kosten bezahlt',
    status: { text: `${prozent(z.bezahlt, z.gestellt)} % bezahlt`, ton: 'erfolg' },
    haupt: {
      wert: formatEuro(z.bezahlt),
      sub: `von ${formatEuro(z.gestellt)} gestellt`,
      balken: {
        segmente: [{ farbe: FARBE.bezahlt, anteil: anteil(z.bezahlt, z.bezahlt + z.offen) }],
        legende: [
          { farbe: FARBE.bezahlt, wert: formatEuro(z.bezahlt), wertFarbe: FARBE.bezahltWert, text: 'bezahlt' },
          { farbe: FARBE.rest, wert: formatEuro(z.offen), wertFarbe: FARBE.restWert, text: 'offen' }
        ]
      }
    },
    neben: [{ label: 'Rechnungen bezahlt', hint: HINWEIS.bezahlt, wert: `${z.anzahlBezahlt} von ${z.anzahl}` }]
  };
}

function unbezahltGruppe(z) {
  return {
    key: 'unbezahlt',
    titel: 'Netto Creator Kosten unbezahlt',
    status: z.anzahlUeberfaellig > 0 ? { text: `${z.anzahlUeberfaellig} überfällig`, ton: 'fehler' } : null,
    haupt: {
      wert: formatEuro(z.offen),
      sub: `von ${formatEuro(z.gestellt)} gestellt`,
      balken: {
        segmente: [
          { farbe: FARBE.ueberfaellig, anteil: anteil(z.ueberfaellig, z.offen) },
          { farbe: FARBE.unbezahlt, anteil: anteil(z.nochNichtFaellig, z.offen) }
        ],
        legende: [
          { farbe: FARBE.ueberfaellig, wert: formatEuro(z.ueberfaellig), wertFarbe: FARBE.ueberfaelligWert, text: 'überfällig' },
          { farbe: FARBE.unbezahlt, wert: formatEuro(z.nochNichtFaellig), wertFarbe: FARBE.unbezahltWert, text: 'noch nicht fällig' }
        ]
      }
    },
    neben: [{
      label: 'Davon überfällig',
      hint: HINWEIS.ueberfaellig,
      wert: formatEuro(z.ueberfaellig),
      wertKlasse: z.ueberfaellig > 0 ? 'kennzahl__wert--fehler' : ''
    }]
  };
}

export function rechnungenGruppen(rows, creatorKosten) {
  const z = rechnungenZahlen(rows, creatorKosten);
  return [kostenGruppe(z), gestelltGruppe(z), bezahltGruppe(z), unbezahltGruppe(z)];
}

export function renderRechnungenKennzahlen(rows, creatorKosten) {
  return renderKennzahlGruppen(rechnungenGruppen(rows, creatorKosten), {
    label: 'Kennzahlen Rechnungen',
    idPrefix: 'rechnungen-kz',
    klasse: 'kennzahl-gruppen--kompakt rechnungen-kennzahlen'
  });
}
