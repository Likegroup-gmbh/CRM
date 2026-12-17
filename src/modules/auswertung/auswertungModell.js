// auswertungModell.js
// Alles, was der Report für eine Sicht braucht, aus Einheiten und Posts: Ausschnitt nach Ebene
// und Linie, Kennzahlen, Fortschritt und offene Einheiten fürs Team.
// Rein, damit Produktions-Tab und Kampagnenseite dasselbe Modell rechnen.

import { berechneKennzahlen, einheitStatus, fortschritt, postsJeEinheit } from './auswertungKennzahlen.js';
import { einheitInLinie } from './auswertungEinheiten.js';
import { cpmStufen, istCpm, kostenJePost } from './auswertungCpm.js';
import { istStandard, normiereGrenzen } from './auswertungAmpel.js';

function ebeneLabel({ ebene, produktion, linie, linienAnzahl }) {
  if (ebene === 'kampagne') return 'Gesamte Kampagne';
  const name = produktion?.name || 'Produktion';
  if (linie) return `${name} · ${linie.name}`;
  return linienAnzahl > 1 ? `${name} · Alle Linien` : name;
}

/**
 * `kostenAnteile` im Ergebnis: Kostenanteil je bestätigtem Post (kostenJePost), auch für Kategorien.
 * `cpmStufen`: Stufen aus der Ampel der Kampagne (`basis.cpmGrenzen`, sonst Standard), `cpmEigen` bei eigener Ampel.
 * @param {{ einheiten: object[], posts: object[], kostenJeVideo?: Object<string, number>, produktionen: object[],
 *   cpmGrenzen?: number[]|null, zielFuer?: (posts: object[]) => number|null }} basis
 * @param {{ ebene: 'linie'|'produktion'|'kampagne', produktionId?: string|null, linieId?: string|null }} sicht
 *   `linieId` filtert nur auf Ebene Linie; ist sie unbekannt, gilt die ganze Produktion.
 */
export function baueModell(basis, { ebene, produktionId = null, linieId = null }) {
  const kampagne = ebene === 'kampagne';
  const produktion = (basis.produktionen || []).find(p => p.id === produktionId) || null;
  const linien = produktion?.linien || [];
  const linie = ebene === 'linie' && linieId ? linien.find(l => l.id === linieId) || null : null;
  const aktiveLinie = linie ? linie.id : null;

  const einheiten = (basis.einheiten || [])
    .filter(e => kampagne || e.produktion?.id === produktionId)
    .filter(e => einheitInLinie(e, aktiveLinie));
  const ids = new Set(einheiten.map(e => e.id));
  const posts = (basis.posts || []).filter(p => ids.has(p.einheitId));
  const einheitenById = new Map(einheiten.map(e => [e.id, e]));

  const cpmGrenzen = normiereGrenzen(basis.cpmGrenzen);
  const kostenJeVideo = basis.kostenJeVideo || {};
  const kostenAnteile = kostenJePost(posts, einheitenById, kostenJeVideo);
  const cpm = istCpm(posts, kostenAnteile);
  const kennzahlen = berechneKennzahlen(posts, { cpm, zielAufrufe: basis.zielFuer?.(posts) ?? null });

  const jeEinheit = postsJeEinheit(posts);
  const status = (e) => einheitStatus(e, jeEinheit.get(e.id) || []);
  const fehlend = einheiten.filter(e => status(e) === 'fehlt');
  const optional = einheiten.filter(e => status(e) === 'optional');
  const pruefen = posts.filter(p => p.status !== 'confirmed');

  const mitLinien = !kampagne && !aktiveLinie && linien.length > 1;

  return {
    ebene,
    kampagne,
    produktion,
    linie,
    titel: ebeneLabel({ ebene, produktion, linie, linienAnzahl: linien.length }),
    mitLinien,
    einheiten,
    einheitenById,
    kostenJeVideo,
    kostenAnteile,
    cpmGrenzen,
    cpmStufen: cpmStufen(cpmGrenzen),
    cpmEigen: !istStandard(cpmGrenzen),
    posts,
    kennzahlen,
    fortschritt: fortschritt(einheiten, posts),
    fehlend,
    optional,
    pruefen
  };
}
