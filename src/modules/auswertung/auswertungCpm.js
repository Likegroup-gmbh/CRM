// auswertungCpm.js
// Ist-CPM der Auswertung: Kosten ÷ Aufrufe × 1.000 (Paper „Ist-CPM · Entwurf D · Wort + Skala ohne
// Ziel“). Kosten sind die des Kooperationsvideos (Spalte „Kosten“ der Kooperationstabelle). Ein
// Video zählt nur mit gepflegten Kosten und mindestens einem bestätigten Post mit Aufrufen. Läuft
// es auf mehreren Posts (Reel und TikTok, Stories am Video), verteilen sich seine Kosten nach
// Aufrufen: jeder dieser Posts hat den CPM des Videos, und jede Ebene oder Kategorie rechnet
// Σ Kosten ÷ Σ Aufrufe, nie ein Mittel der Einzelwerte. Rein ohne DOM.

import { bestaetigtePosts } from './auswertungKennzahlen.js';
import { STANDARD_GRENZEN, bereichText, normiereGrenzen } from './auswertungAmpel.js';

/** `ton` ist der Status-Tag im Gruppenkopf; KennzahlGruppen kennt nur info, erfolg, warnung, fehler. */
const STUFEN_BASIS = [
  { key: 'top', label: 'Top', ton: 'erfolg' },
  { key: 'guenstig', label: 'Günstig', ton: 'erfolg' },
  { key: 'ueblich', label: 'Üblich', ton: 'warnung' },
  { key: 'teuer', label: 'Teuer', ton: 'fehler' },
  { key: 'sehr-teuer', label: 'Sehr teuer', ton: 'fehler' }
];

/**
 * Stufen ohne Zielwert aus den Grenzen der Kampagne (auswertungAmpel), `bis` inklusive. Die letzte
 * Stufe hat kein Limit und endet für die Skala 20 € über der letzten Grenze, frühestens bei 80 €.
 * @param {number[]} [grenzen] - vier aufsteigende Grenzen, sonst Standard
 */
export function cpmStufen(grenzen = STANDARD_GRENZEN) {
  const g = normiereGrenzen(grenzen);
  return STUFEN_BASIS.map((s, i) => ({ ...s, bis: i < g.length ? g[i] : Infinity, bereich: bereichText(g, i) }));
}

/** Stufen mit den Standard-Grenzen 20, 30, 50 und 60 €. */
export const CPM_STUFEN = cpmStufen(STANDARD_GRENZEN);

const skalaEnde = (stufen) => Math.max(80, stufen[stufen.length - 2].bis + 20);

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Stufe zum Wert, null ohne Wert. */
export function cpmStufe(wert, stufen = CPM_STUFEN) {
  if (zahl(wert) == null) return null;
  return stufen.find(s => wert <= s.bis) || stufen[stufen.length - 1];
}

/**
 * Lage des Werts auf der Skala aus gleich breiten Stufen: Index der Stufe und Anteil 0..1 darin.
 * Über der letzten Grenze läuft der Anteil bis zum Skalenende und bleibt dann am Rand.
 */
export function cpmPosition(wert, stufen = CPM_STUFEN) {
  const stufe = cpmStufe(wert, stufen);
  if (!stufe) return null;
  const index = stufen.indexOf(stufe);
  const von = index ? stufen[index - 1].bis : 0;
  const bis = Number.isFinite(stufe.bis) ? stufe.bis : skalaEnde(stufen);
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
