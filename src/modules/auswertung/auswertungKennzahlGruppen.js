// auswertungKennzahlGruppen.js
// Kennzahlen der Auswertung auf der Kampagnenseite als drei Gruppen (Paper „Kampagne · 00 Übersicht ·
// Auswertung · Kennzahlen Entwurf 3 · Auf einen Blick“): Reichweite, Reaktionen, Wirkung & Kosten.
// Labels, Hinweise und Leertexte kommen aus auswertungKacheln.js wie im Report. Aufrufe und
// Interaktionen zeigen ihren Anteil je Plattform; die Legende dazu steht rechts in der Werkzeugleiste.

import { renderKennzahlGruppen, renderKennzahlLegende } from '../../core/components/KennzahlGruppen.js';
import { kompakt, prozent, wertNachArt } from './auswertungFormat.js';
import { KACHELN, kachelSub, kachelWert, zaehlAttrs } from './auswertungKacheln.js';
import { anteileJeKategorie } from './auswertungKategorien.js';
import { cpmStatus, renderCpmKennzahl } from './auswertungCpmZelle.js';
import { renderAmpelKnopf, renderAmpelLabel } from './auswertungAmpelPopover.js';

const KACHEL = Object.fromEntries(KACHELN.map(k => [k.key, k]));

const GRUPPEN = [
  { key: 'reichweite', titel: 'Reichweite', frage: 'Wie viele haben es gesehen?', haupt: 'aufrufe', neben: ['reach', 'wiedergabe'] },
  { key: 'reaktionen', titel: 'Reaktionen', frage: 'Wie gut kam es an?', haupt: 'interaktionen', neben: ['likes', 'kommentare'] },
  { key: 'wirkung', titel: 'Wirkung & Kosten', frage: 'Was hat es gebracht?', haupt: 'kosten', neben: ['klicks', 'sticker'] }
];

const dezimal = v => v.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function kennzahl(key, k) {
  const kachel = KACHEL[key];
  const wert = kachelWert(kachel, k);
  return {
    label: kachel.label,
    hint: kachel.hint,
    wert: wertNachArt(kachel.art, wert),
    attrs: wert == null ? '' : zaehlAttrs(kachel.key, wert, kachel.art),
    wertKlasse: wert == null ? 'auswertung-stat__leer' : '',
    sub: kachelSub(kachel, k)
  };
}

const segmente = (anteile, feld, basis) => anteile.map(a => ({ farbe: a.farbe, anteil: basis > 0 ? (a[feld] / basis) * 100 : 0 }));
const ariaListe = (titel, anteile, feld) => `${titel} je Plattform: ${anteile.filter(a => a[feld] > 0).map(a => `${a.label} ${kompakt(a[feld])}`).join(', ')}`;

/** Aufrufe je Plattform; mit Ziel als Anteil am Ziel, sonst am Ganzen. */
function aufrufeBalken(k, anteile) {
  if (!(k.aufrufe > 0)) return null;
  const basis = k.zielAufrufe || k.aufrufe;
  return {
    label: ariaListe('Aufrufe', anteile, 'aufrufe'),
    segmente: segmente(anteile, 'aufrufe', basis),
    text: k.zielQuote == null ? '' : `${prozent(k.zielQuote, 0)} von ${kompakt(k.zielAufrufe)} Ziel`
  };
}

function interaktionenBalken(k, anteile) {
  if (!(k.interaktionen > 0)) return null;
  return {
    label: ariaListe('Interaktionen', anteile, 'interaktionen'),
    segmente: segmente(anteile, 'interaktionen', k.interaktionen),
    werte: anteile.filter(a => a.interaktionen > 0).map(a => ({ wert: kompakt(a.interaktionen), wertFarbe: a.farbe }))
  };
}

/**
 * @param {object} modell - Modell der Kategorie (modellDerKategorie)
 * @param {{ zeigeKosten?: boolean, ampel?: boolean }} [opts] - ohne Preis-Sicht führt Link-Klicks die dritte
 *   Gruppe; `ampel`: „Ampel anpassen“ im Kopf von Wirkung & Kosten und „Standard-Ampel“ an der Kennzahl (nur Team)
 */
export function renderKennzahlGruppenAuswertung(modell, { zeigeKosten = false, ampel = false } = {}) {
  const k = modell.kennzahlen || {};
  const stufen = modell.cpmStufen;
  const anteile = anteileJeKategorie(modell.posts);
  const gruppen = GRUPPEN.map((g) => {
    const [haupt, ...neben] = g.haupt === 'kosten' && !zeigeKosten ? g.neben : [g.haupt, ...g.neben];
    const hauptwert = kennzahl(haupt, k);
    const mitAmpel = ampel && haupt === 'kosten';
    if (haupt === 'aufrufe') hauptwert.balken = aufrufeBalken(k, anteile);
    if (haupt === 'kosten') hauptwert.zusatzHtml = renderCpmKennzahl(k.kostenPro1000, stufen);
    if (mitAmpel) hauptwert.labelRechtsHtml = renderAmpelLabel(modell.cpmEigen);
    if (haupt === 'interaktionen') {
      hauptwert.balken = interaktionenBalken(k, anteile);
      if (k.interaktionen != null && k.aufrufe > 0) hauptwert.sub += ` · ${dezimal((k.interaktionen / k.aufrufe) * 100)} je 100 Aufrufe`;
    }
    const status = haupt === 'kosten' ? cpmStatus(k.kostenPro1000, stufen) : null;
    return {
      key: g.key, titel: g.titel, frage: g.frage, status,
      aktionHtml: mitAmpel ? renderAmpelKnopf() : '',
      haupt: hauptwert, neben: neben.map(key => kennzahl(key, k))
    };
  });
  return renderKennzahlGruppen(gruppen, { idPrefix: 'auswertung-kennzahlen', klasse: 'auswertung-kennzahl-gruppen' });
}

/** Legende „Aufrufe ● Instagram 820K …“ über die ganze Ebene; leer ohne Aufrufe. */
export function auswertungLegendeHtml(modell) {
  const anteile = anteileJeKategorie(modell?.posts).filter(a => a.aufrufe > 0);
  if (!anteile.length) return '';
  return `<span class="auswertung-legende__titel">Aufrufe</span>${renderKennzahlLegende(anteile.map(a => ({ farbe: a.farbe, text: `${a.label} ${kompakt(a.aufrufe)}` })))}`;
}
