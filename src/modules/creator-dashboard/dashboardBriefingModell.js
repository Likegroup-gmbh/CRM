// dashboardBriefingModell.js
// Bereitet ein Briefing für die Creator-Ansicht auf (Paper: Kooperation · Briefing).
// Inhalt und Wortlaut kommen aus briefingSektionen (wie das Creator-PDF), nicht aus einer Kopie.

import { escapeHtml } from '../../core/format.js';
import { briefingSektionen } from '../briefing/briefingDokument.js';
import { formatBriefingWert } from '../briefing/briefingWertAnzeige.js';
import { datumKurz } from './dashboardUebersicht.js';

const WICHTIG_FELD = 'vorgabe_pflicht';

/** Das Detail-Objekt, das briefingSektionen und createBriefingPdf erwarten. */
export function briefingDetail(briefing) {
  const fmt = { escape: escapeHtml, formatDate: datumKurz };
  return {
    briefing,
    escape: escapeHtml,
    formatDate: datumKurz,
    formatValue: (field, value) => formatBriefingWert(field, value, fmt)
  };
}

/** Freitext mit Zeilen ("- …", "1. …", "• …") als Liste ohne Aufzählungszeichen. */
export function alsPunkte(text) {
  return String(text || '')
    .split(/\n+/)
    .map(z => z.replace(/^\s*(?:[-–•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
}

function eintragText(eintrag) {
  if (!eintrag) return '';
  if (eintrag.text) return eintrag.text;
  const div = typeof document !== 'undefined' ? document.createElement('div') : null;
  if (!div) return '';
  div.innerHTML = eintrag.html || '';
  return div.textContent.trim();
}

function videoText(anzahl) {
  const n = Number(anzahl) || 0;
  if (!n) return '';
  return n === 1 ? '1 Video' : `${n} Videos`;
}

function untertitel(eintraege) {
  const labels = [];
  for (const e of eintraege) {
    const label = e.art === 'produkt' ? 'Produkt' : e.label;
    if (label && !labels.includes(label)) labels.push(label);
    if (labels.length === 3) break;
  }
  return labels.join(', ');
}

/**
 * @param {object} koop - Antwort der Aktion `kooperation`
 * @returns {{ eckdaten, wichtig, sektionen, detail }}
 */
export function dashboardBriefing(koop) {
  const detail = briefingDetail(koop.briefing || {});
  const roh = koop.briefing ? briefingSektionen(detail) : [];
  const alle = roh.flatMap(s => s.eintraege);
  const feld = (name) => alle.find(e => e.field?.name === name);

  const eckdaten = [
    { iconKey: 'calendar-days', label: 'Content-Abgabe', wert: datumKurz(koop.contentAbgabe) },
    { iconKey: 'play-circle', label: 'Videolänge', wert: eintragText(feld('videolaenge')) },
    { iconKey: 'device-phone', label: 'Format', wert: eintragText(feld('seitenverhaeltnisse')) },
    { iconKey: 'squares-2x2', label: 'Plattform', wert: eintragText(feld('plattformen')) }
  ];

  const pflicht = koop.briefing?.[WICHTIG_FELD];
  const punkte = alsPunkte(pflicht);
  const wichtig = punkte.length
    ? { id: 'wichtig', titel: 'Das Wichtigste in Kürze', untertitel: videoText(koop.videoanzahl), punkte }
    : null;

  const sektionen = roh
    .map(s => {
      const eintraege = s.eintraege.filter(e => !(wichtig && e.field?.name === WICHTIG_FELD));
      return { id: s.id, titel: s.titel, hinweis: s.hinweis, untertitel: untertitel(eintraege), eintraege };
    })
    .filter(s => s.eintraege.length);

  return { eckdaten, wichtig, sektionen, detail };
}
