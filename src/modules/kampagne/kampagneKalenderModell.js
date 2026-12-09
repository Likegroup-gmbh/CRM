// kampagneKalenderModell.js
// Modell der Sicht „Kalender“ auf der Kampagnenseite: Kooperationsvideos aller Produktionen der Kampagne,
// eingefärbt nach Produktion (Paper „12 · Videos · Kalender · V7 · Kampagnenübersicht“). Reine Funktionen,
// kein DOM, kein Supabase.

import { filterListe, nachCreator, videoEintraege } from '../video-browser/videoBrowserKalenderData.js';
import { sucheNormal } from '../video-browser/videoBrowserSuche.js';

// Reihenfolge der Produktionen auf der Seite, ab der neunten wiederholen sich die Farben
export const PRODUKTION_FARBEN = [
  { bg: 'var(--brand-50)', dot: 'var(--brand-700)', text: 'var(--brand-950)' },
  { bg: 'var(--cyan-50)', dot: 'var(--cyan-700)', text: 'var(--cyan-700)' },
  { bg: 'var(--purple-50)', dot: 'var(--purple-500)', text: 'var(--purple-700)' },
  { bg: 'var(--amber-50)', dot: 'var(--amber-700)', text: 'var(--amber-700)' },
  { bg: 'var(--blue-50)', dot: 'var(--blue-500)', text: 'var(--blue-700)' },
  { bg: 'var(--green-50)', dot: 'var(--green-500)', text: 'var(--green-700)' },
  { bg: 'var(--orange-50)', dot: 'var(--orange-500)', text: 'var(--orange-700)' },
  { bg: 'var(--red-50)', dot: 'var(--red-500)', text: 'var(--red-700)' }
];
const OHNE_FARBE = { bg: 'var(--gray-50)', dot: 'var(--gray-400)', text: 'var(--gray-600)' };
export const OHNE_PRODUKTION = 'Ohne Produktion';

const FORMATE = {
  'Instagram Reel': { label: 'Reel', icon: 'instagram' },
  'Instagram Story': { label: 'Story', icon: 'instagram' },
  TikTok: { label: 'TikTok', icon: 'tiktok' },
  'YouTube Short': { label: 'Short', icon: 'play-circle' },
  'YouTube Long': { label: 'YouTube', icon: 'play-circle' }
};

/** Content-Format für das Icon: die erste Plattform der Liste (sonst das erste Format), sonst das Altfeld Content-Art. */
export function formatVon(contentFormat, contentArt) {
  const liste = contentFormat || [];
  const erstes = liste.find(f => FORMATE[f]) || liste[0];
  if (erstes) return FORMATE[erstes] || { label: erstes, icon: null };
  return contentArt ? { label: contentArt, icon: null } : null;
}

/**
 * Alle Content-Formate fürs Etikett: erst die Plattformen kurz (Reel, TikTok), dann der Typ (UGC,
 * Influencer …), jedes einmal. Ohne Content-Format das Altfeld Content-Art.
 * @returns {string[]}
 */
export function formatTexte(contentFormat, contentArt) {
  const liste = [...new Set(contentFormat || [])];
  if (!liste.length) return contentArt ? [contentArt] : [];
  return [...liste.filter(f => FORMATE[f]).map(f => FORMATE[f].label), ...liste.filter(f => !FORMATE[f])];
}

/** Zeile „Reel · UGC“ unter dem Creator: Plattform und Typ, ohne Video-Nummer. Gilt für Ansicht und PDF-Export. */
export const formatText = (e) => (e.formate || []).filter(Boolean).join(' · ');

const TRENNER = /^[\s\-–—|:·,/]+/;

/**
 * Namen ohne den gemeinsamen Anfang ("Ninja Q4 - Crispi", "Ninja Q4- Slushi" → "Crispi", "Slushi"),
 * geschnitten an einer Wortgrenze. Bleibt ein Name leer, gelten die vollen Namen.
 */
export function kurzNamen(namen) {
  if (namen.length < 2) return namen;
  let n = namen.reduce((len, name) => {
    let i = 0;
    while (i < len && i < name.length && name[i] === namen[0][i]) i += 1;
    return i;
  }, namen[0].length);
  while (n > 0 && namen.some(name => /[\p{L}\p{N}]/u.test(name[n] || '') && /[\p{L}\p{N}]/u.test(name[n - 1]))) n -= 1;
  const kurz = namen.map(name => name.slice(n).replace(TRENNER, '').trim());
  return n && kurz.every(Boolean) ? kurz : namen;
}

/**
 * Farbe als Index in PRODUKTION_FARBEN: die Wahl dieser Sitzung (`farben`, null = automatisch), sonst die
 * gespeicherte (`produktion.farbe`), sonst die der Reihenfolge.
 */
function farbIndex(farben, p, i) {
  const sitzung = farben?.[p.id];
  const wahl = sitzung === undefined ? p.farbe : sitzung;
  return Number.isInteger(wahl) && PRODUKTION_FARBEN[wahl] ? wahl : i % PRODUKTION_FARBEN.length;
}

function produktionIndex(produktionen, farben) {
  const liste = produktionen || [];
  const namen = liste.map(p => p.name || 'Produktion');
  const kurz = kurzNamen(namen);
  return new Map(liste.map((p, i) => [p.id, {
    id: p.id, name: namen[i], kurz: kurz[i], farbe: PRODUKTION_FARBEN[farbIndex(farben, p, i)]
  }]));
}

/**
 * Die Farben hängen an allen Produktionen der Kampagne, auch wenn `scope` (Umfang im Videos-Tab) nur eine zeigt.
 * Die gespeicherte Wahl steht an der Produktion (`farbe`, Index in PRODUKTION_FARBEN), `farben` überschreibt sie je
 * Produktions-ID für die Sitzung (Popover „Produktionen“, null = automatisch).
 * @param {object[]} rows - loadPostingVideos
 * @param {{ produktionen?: Array<{ id: string, name?: string, farbe?: number|null }>, dateien?: Map<string, object>,
 *   scope?: object, farben?: Record<string, number|null> }} ctx
 * @returns {{ eintraege: object[], produktionen: Array<{ id: string|null, name: string, farbe: object, anzahl: number }> }}
 */
export function kalenderModell(rows, { produktionen = [], dateien = new Map(), scope = undefined, farben = null } = {}) {
  const index = produktionIndex(produktionen, farben);
  const ohne = { id: null, name: OHNE_PRODUKTION, kurz: OHNE_PRODUKTION, farbe: OHNE_FARBE };
  const eintraege = videoEintraege(rows, scope).map((e) => {
    const produktion = index.get(e.produktionId) || ohne;
    return {
      ...e,
      produktion,
      format: formatVon(e.contentFormat, e.contentArt),
      formate: formatTexte(e.contentFormat, e.contentArt),
      datei: dateien.get(e.id) || null,
      suche: `${e.suche} ${sucheNormal(produktion.name)}`
    };
  });

  const anzahl = new Map();
  eintraege.forEach(e => anzahl.set(e.produktion.id, (anzahl.get(e.produktion.id) || 0) + 1));
  const liste = [...index.values()].filter(p => anzahl.has(p.id));
  if (anzahl.has(null)) liste.push(ohne);
  return { eintraege, produktionen: liste.map(p => ({ ...p, anzahl: anzahl.get(p.id) })) };
}

/**
 * Sichtbare Einträge nach Suche und ausgeblendeten Produktionen, getrennt in Kalender und Liste.
 * @param {Set<string|null>} ausgeblendet - Produktions-IDs (null = ohne Produktion)
 */
export function sichtbar(modell, { suche = '', ausgeblendet = new Set() } = {}) {
  const treffer = filterListe(modell.eintraege, suche).filter(e => !ausgeblendet.has(e.produktion.id));
  const geplant = treffer
    .filter(e => e.postingDatum)
    .sort((a, b) => a.postingDatum.localeCompare(b.postingDatum) || nachCreator(a, b));
  const ohneDatum = treffer.filter(e => !e.postingDatum).sort(nachCreator);
  return { geplant, ohneDatum };
}

const plural = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

/** Zähler rechts in der Werkzeugleiste: "42 Videos · 31 geplant · 11 ohne Datum". */
export function zaehlerText({ geplant, ohneDatum }) {
  return `${plural(geplant.length + ohneDatum.length, 'Video', 'Videos')} · ${geplant.length} geplant · ${ohneDatum.length} ohne Datum`;
}
