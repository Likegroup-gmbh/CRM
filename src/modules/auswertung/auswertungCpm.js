// auswertungCpm.js
// Ist-CPM der Auswertung: Kosten ÷ Aufrufe × 1.000 (Paper „Ist-CPM · Entwurf D · Wort + Skala ohne
// Ziel“). Kosten sind die des Kooperationsvideos (Spalte „Kosten“ der Kooperationstabelle). Ein
// Video zählt nur mit gepflegten Kosten und mindestens einem bestätigten Post mit Aufrufen. Läuft
// es auf mehreren Posts (Reel und TikTok, Stories am Video), verteilen sich seine Kosten nach
// Aufrufen: jeder dieser Posts hat den CPM des Videos, und jede Ebene oder Kategorie rechnet
// Σ Kosten ÷ Σ Aufrufe, nie ein Mittel der Einzelwerte. Rein ohne DOM.

import { bestaetigtePosts } from './auswertungKennzahlen.js';

/**
 * Feste Stufen ohne Zielwert, `bis` inklusive. Die letzte Stufe endet für die Skala bei `SKALA_ENDE`.
 * `ton` ist der Status-Tag im Gruppenkopf; KennzahlGruppen kennt nur info, erfolg, warnung, fehler.
 */
export const CPM_STUFEN = [
  { key: 'top', label: 'Top', bis: 20, bereich: 'bis 20 €', ton: 'erfolg' },
  { key: 'guenstig', label: 'Günstig', bis: 30, bereich: 'über 20 bis 30 €', ton: 'erfolg' },
  { key: 'ueblich', label: 'Üblich', bis: 50, bereich: 'über 30 bis 50 €', ton: 'warnung' },
  { key: 'teuer', label: 'Teuer', bis: 60, bereich: 'über 50 bis 60 €', ton: 'fehler' },
  { key: 'sehr-teuer', label: 'Sehr teuer', bis: Infinity, bereich: 'über 60 €', ton: 'fehler' }
];

const SKALA_ENDE = 80;

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Stufe zum Wert, null ohne Wert. */
export function cpmStufe(wert) {
  if (zahl(wert) == null) return null;
  return CPM_STUFEN.find(s => wert <= s.bis) || CPM_STUFEN[CPM_STUFEN.length - 1];
}

/**
 * Lage des Werts auf der Skala aus gleich breiten Stufen: Index der Stufe und Anteil 0..1 darin.
 * Über der letzten Grenze läuft der Anteil bis `SKALA_ENDE` und bleibt dann am Rand.
 */
export function cpmPosition(wert) {
  const stufe = cpmStufe(wert);
  if (!stufe) return null;
  const index = CPM_STUFEN.indexOf(stufe);
  const von = index ? CPM_STUFEN[index - 1].bis : 0;
  const bis = Number.isFinite(stufe.bis) ? stufe.bis : SKALA_ENDE;
  const anteil = Math.min(1, Math.max(0, (wert - von) / (bis - von)));
  return { index, anteil };
}

/**
 * Kostenanteil je bestätigtem Post. Muss über alle Posts der Ebene laufen, nicht über eine
 * Kategorie, damit ein Video seine Kosten auf alle seine Posts verteilt.
 * @param {object[]} posts - Posts der Ebene
 * @param {Map<string, object>} einheitenById
 * @param {Object<string, number>} kostenJeVideo - videoId → Kosten netto
 * @returns {Map<string, { videoId: string, kosten: number, aufrufe: number, cpm: number,
 *   video: { kosten: number, aufrufe: number, posts: number } }>} postId → Anteil
 */
export function kostenJePost(posts, einheitenById, kostenJeVideo = {}) {
  const jeVideo = new Map();
  bestaetigtePosts(posts).forEach((p) => {
    const views = zahl(p.metrics?.views);
    const videoId = einheitenById?.get(p.einheitId)?.videoId;
    const kosten = videoId ? zahl(kostenJeVideo?.[videoId]) : null;
    if (!p.id || views == null || views <= 0 || kosten == null || kosten <= 0) return;
    if (!jeVideo.has(videoId)) jeVideo.set(videoId, { kosten, aufrufe: 0, posts: [] });
    const video = jeVideo.get(videoId);
    video.aufrufe += views;
    video.posts.push({ id: p.id, views });
  });
  const out = new Map();
  jeVideo.forEach((v, videoId) => {
    const video = { kosten: v.kosten, aufrufe: v.aufrufe, posts: v.posts.length };
    const cpm = (v.kosten / v.aufrufe) * 1000;
    v.posts.forEach(({ id, views }) => out.set(id, { videoId, kosten: (v.kosten * views) / v.aufrufe, aufrufe: views, cpm, video }));
  });
  return out;
}

/**
 * Ist-CPM über die Posts, die einen Kostenanteil haben.
 * @param {object[]} posts - Posts der Ebene oder Kategorie
 * @param {ReturnType<typeof kostenJePost>} anteile
 * @returns {{ kosten: number|null, aufrufe: number|null, cpm: number|null, videos: number }}
 */
export function istCpm(posts, anteile) {
  let kosten = 0;
  let aufrufe = 0;
  const videos = new Set();
  (posts || []).forEach((p) => {
    const anteil = anteile?.get(p.id);
    if (!anteil) return;
    kosten += anteil.kosten;
    aufrufe += anteil.aufrufe;
    videos.add(anteil.videoId);
  });
  if (!videos.size) return { kosten: null, aufrufe: null, cpm: null, videos: 0 };
  return { kosten, aufrufe, cpm: (kosten / aufrufe) * 1000, videos: videos.size };
}
