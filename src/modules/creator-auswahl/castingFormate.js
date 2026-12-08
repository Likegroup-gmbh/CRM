// castingFormate.js
// Formatzeilen der Casting-Tabelle: Reels und Stories auf Instagram, Videos und
// Stories auf TikTok. Jede Plattform steht als Block untereinander, darin eine
// Zeile je Format. Welche Formate eine Liste zeigt, folgt den Preset-Schluesseln
// in hidden_columns (sourcingSpaltenPreset), eine eigene Einstellung gibt es nicht.

import { TIKTOK_SPALTEN } from './sourcingSpaltenKatalog.js';

/**
 * Felder je Format. Reels und Videos haben die oeffentlichen Views aus dem
 * Profilabruf; Stories haben Reichweite und Link-Klicks aus den Insights,
 * die der Creator schickt, und dazu den Stand dieser Anfrage.
 */
export const FORMATE = Object.freeze([
  Object.freeze({
    key: 'ig_reel', plattform: 'instagram', label: 'Reels', story: false,
    views12: 'ig_views_12', views30: 'ig_views_30', preis: 'preis_reels',
    presetKey: 'cp-col-views-ig-12'
  }),
  Object.freeze({
    key: 'ig_story', plattform: 'instagram', label: 'Stories', story: true,
    reichweite: 'ig_story_reichweite', klicks: 'ig_story_link_klicks', status: 'ig_story_status',
    preis: 'preis_story', presetKey: 'cp-col-preis-story'
  }),
  Object.freeze({
    key: 'tt_video', plattform: 'tiktok', label: 'Videos', story: false,
    views12: 'tt_views_12', views30: 'tt_views_30', preis: 'preis_tiktok_video',
    presetKey: 'cp-col-views-tt-12'
  }),
  Object.freeze({
    key: 'tt_story', plattform: 'tiktok', label: 'Stories', story: true,
    reichweite: 'tt_story_reichweite', klicks: 'tt_story_link_klicks', status: 'tt_story_status',
    preis: 'preis_tiktok_story', presetKey: 'cp-col-preis-tt-story'
  })
]);

/**
 * TikTok-Stories werden nicht mehr gebraucht: Formatzeile, Story-Status, Reichweite, Link-Klicks und
 * Preis sind nirgends sichtbar (Tabelle, Detailansicht, Formular). Die DB-Felder (tt_story_*,
 * preis_tiktok_story) bleiben. `true` blendet alles wieder ein.
 */
export const TIKTOK_STORY_SICHTBAR = false;

/** Das Format zeigt die Casting-Ansicht, solange es nicht projektweit abgeschaltet ist */
export function formatSichtbar(format) {
  return TIKTOK_STORY_SICHTBAR || format.key !== 'tt_story';
}

export const STORY_STATUS_NICHT_ANGEFRAGT = 'nicht_angefragt';
export const STORY_STATUS_ERHALTEN = 'erhalten';

/** Stand der Story-Insights beim Creator */
export const STORY_STATUS_OPTIONS = Object.freeze([
  { value: 'nicht_angefragt', label: 'Nicht angefragt', color: 'var(--gray-300)' },
  { value: 'angefragt', label: 'Angefragt', color: 'var(--warning)' },
  { value: 'erhalten', label: 'Erhalten', color: 'var(--success)' }
]);

export const STORY_STATUS_FELDER = Object.freeze(FORMATE.filter(f => f.story).map(f => f.status));

/** Ganzzahl-Felder der Stories, die von Hand gepflegt werden */
export const STORY_ZAHL_FELDER = Object.freeze(
  FORMATE.filter(f => f.story).flatMap(f => [f.reichweite, f.klicks])
);

export function isStoryStatus(value) {
  return STORY_STATUS_OPTIONS.some(o => o.value === value);
}

export function storyStatus(item, format) {
  return item?.[format.status] || STORY_STATUS_NICHT_ANGEFRAGT;
}

/** Platzhalterzeile fuer eine Plattform, die nur ihren Link zeigt (z. B. UGC-Listen) */
function nurLinkZeile(plattform) {
  return { key: `${plattform}_profil`, plattform, label: '', story: false, nurLink: true };
}

/**
 * Bloecke der Liste, Instagram vor TikTok. Eine Plattform ohne sichtbares Format,
 * deren Link-Zeile aber sichtbar ist, bekommt eine einzelne Zeile fuer den Link.
 * @param {string[]} hiddenColumns hidden_columns samt Plattformen der Eintraege
 * @returns {{plattform: string, formate: object[]}[]}
 */
export function sichtbareFormatBloecke(hiddenColumns) {
  const hidden = new Set(hiddenColumns || []);
  const plattformSichtbar = {
    instagram: !hidden.has('cp-col-link-ig'),
    // wie listeZeigtTiktok in sourcingSpaltenSichtbarkeit, das dieses Modul importiert
    tiktok: TIKTOK_SPALTEN.some(key => !hidden.has(key))
  };

  return ['instagram', 'tiktok']
    .filter(plattform => plattformSichtbar[plattform])
    .map(plattform => {
      const formate = FORMATE.filter(f => f.plattform === plattform && formatSichtbar(f) && !hidden.has(f.presetKey));
      return { plattform, formate: formate.length ? formate : [nurLinkZeile(plattform)] };
    });
}

/** Alle Zeilen der Liste in Renderreihenfolge, jeweils mit dem Index im Block */
export function sichtbareFormatZeilen(hiddenColumns) {
  return sichtbareFormatBloecke(hiddenColumns).flatMap(block =>
    block.formate.map((format, index) => ({ ...format, ersteImBlock: index === 0 }))
  );
}

/**
 * Spalten mit Formatzeilen und die Formate, die in ihnen einen Wert haben. Eine
 * Spalte ist sichtbar, solange die Liste mindestens eines dieser Formate zeigt.
 */
const FORMAT_SPALTEN = Object.freeze({
  'cp-col-plattform': () => true,
  'cp-col-views-12': f => !f.nurLink,
  'cp-col-views-30': f => !f.nurLink && !f.story,
  'cp-col-preis-stueck': f => !f.nurLink,
  'cp-col-prognose-cpm-12': f => !f.nurLink,
  'cp-col-prognose-cpm-30': f => !f.nurLink && !f.story,
  'cp-col-link-klicks': f => !!f.story,
  'cp-col-link-ctr': f => !!f.story
});

export function istFormatSpalte(columnClass) {
  return Object.prototype.hasOwnProperty.call(FORMAT_SPALTEN, columnClass);
}

export function formatSpalteHatZeilen(columnClass, hiddenColumns) {
  const regel = FORMAT_SPALTEN[columnClass];
  return !!regel && sichtbareFormatZeilen(hiddenColumns).some(regel);
}
