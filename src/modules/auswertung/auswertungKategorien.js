// auswertungKategorien.js
// Kategorien des Reports (ADR 0094): Gesamt, Instagram (Reels und Posts), TikTok und Stories.
// Eine Kategorie schneidet das Modell zu, bevor Kacheln und Post-Tabelle es lesen: Posts der
// Plattformen, Kennzahlen daraus, Stand und Rang je Kategorie. Rein ohne DOM, damit Report und
// Tests dasselbe Modell sehen. „Gesamt“ ist das Modell selbst, unverändert.
//
// Kosten und Ziel gehören zur ganzen Produktion, nicht zu einer Plattform. Ihre Kacheln bleiben
// in einer Kategorie leer, statt den ganzen Verbrauch durch einen Teil der Aufrufe zu teilen.

import { berechneKennzahlen, bestaetigtePosts } from './auswertungKennzahlen.js';

export const STANDARD_KATEGORIE = 'gesamt';

export const KATEGORIEN = [
  { value: 'gesamt', label: 'Gesamt', plattformen: null },
  { value: 'instagram', label: 'Instagram', plattformen: ['ig_reel', 'ig_post'] },
  { value: 'tiktok', label: 'TikTok', plattformen: ['tiktok'] },
  { value: 'stories', label: 'Stories', plattformen: ['ig_story'] }
];

/** Gültige Kategorie, sonst Gesamt (URL, alter Zustand). */
export const kategorieWert = (value) => (KATEGORIEN.some(k => k.value === value) ? value : STANDARD_KATEGORIE);

const kategorieVon = (value) => KATEGORIEN.find(k => k.value === value) || KATEGORIEN[0];

/** Gehört der Post zur Kategorie? Gesamt nimmt jeden, auch Plattformen ohne eigene Kategorie. */
export function postInKategorie(post, kategorie) {
  const { plattformen } = kategorieVon(kategorie);
  return !plattformen || plattformen.includes(post?.plattform);
}

/**
 * Eine Einheit ohne Post hat keine Plattform. Nur eine Story erwartet eindeutig einen Story-Post;
 * Videos und Stills (Reel, Post oder TikTok) stehen deshalb nur in Gesamt auf „Fehlt“.
 */
export function offeneEinheitInKategorie(einheit, kategorie) {
  if (kategorieVon(kategorie).plattformen === null) return true;
  return kategorie === 'stories' && einheit?.art === 'story';
}

/**
 * Das Modell, wie es eine Kategorie sieht. Gesamt gibt `modell` selbst zurück.
 * Zusätzlich: `kategorie` und `kategorieLabel` (nur in einer Kategorie gesetzt).
 * @param {object} modell - baueModell
 * @param {string} kategorie - Wert aus KATEGORIEN
 */
export function modellDerKategorie(modell, kategorie) {
  const { value, label, plattformen } = kategorieVon(kategorie);
  if (!plattformen) return modell;

  const posts = modell.posts.filter(p => postInKategorie(p, value));
  const pruefen = posts.filter(p => p.status !== 'confirmed');
  const fehlend = modell.fehlend.filter(e => offeneEinheitInKategorie(e, value));
  const optional = modell.optional.filter(e => offeneEinheitInKategorie(e, value));

  const sichtbar = new Set([...posts.map(p => p.einheitId), ...fehlend.map(e => e.id), ...optional.map(e => e.id)]);
  const bestaetigt = bestaetigtePosts(posts).length;
  return {
    ...modell,
    kategorie: value,
    kategorieLabel: label,
    einheiten: modell.einheiten.filter(e => sichtbar.has(e.id)),
    posts,
    kennzahlen: { ...berechneKennzahlen(posts), kategorie: value },
    fortschritt: {
      bestaetigt,
      pruefen: pruefen.length,
      fehlt: fehlend.length,
      offen: pruefen.length + fehlend.length,
      gesamt: bestaetigt + pruefen.length + fehlend.length
    },
    fehlend,
    optional,
    pruefen
  };
}
