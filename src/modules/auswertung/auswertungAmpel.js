// auswertungAmpel.js
// Ampel des Ist-CPM je Kampagne (ADR 0099): vier Grenzen in Euro für Top, Günstig, Üblich und Teuer,
// jede inklusive, „Sehr teuer“ hat kein Limit. Hier nur die Regeln für die Grenzen, rein ohne DOM:
// Standard, Prüfen gespeicherter Werte, Schritte im Popover und die Bereichstexte.

export const STANDARD_GRENZEN = Object.freeze([20, 30, 50, 60]);

const MIN = 1;
const MAX = 999;

const euroText = (v) => `${v}\u00a0€`;

/** Gespeicherte Grenzen (kampagne.cpm_grenzen) prüfen; alles Unbrauchbare wird zum Standard. */
export function normiereGrenzen(roh) {
  if (!Array.isArray(roh) || roh.length !== STANDARD_GRENZEN.length) return [...STANDARD_GRENZEN];
  const werte = roh.map(v => Math.round(Number(v)));
  const gueltig = werte.every((v, i) => Number.isFinite(v) && v >= MIN && v <= MAX && (i === 0 || v > werte[i - 1]));
  return gueltig ? werte : [...STANDARD_GRENZEN];
}

export const gleicheGrenzen = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export const istStandard = (grenzen) => gleicheGrenzen(normiereGrenzen(grenzen), STANDARD_GRENZEN);

/** Wie viele Grenzen im Entwurf anders sind als gespeichert. */
export const zaehleAenderungen = (entwurf, gespeichert) => entwurf.filter((v, i) => v !== gespeichert[i]).length;

/** Erlaubter Bereich einer Grenze: über der vorigen, unter der nächsten. */
export function grenzenSpanne(grenzen, i) {
  return {
    min: i > 0 ? grenzen[i - 1] + 1 : MIN,
    max: i < grenzen.length - 1 ? grenzen[i + 1] - 1 : MAX
  };
}

/** Neue Grenzen mit `wert` an Stelle `i`, in ganze Euro und in die Spanne gezwungen. */
export function setzeGrenze(grenzen, i, wert) {
  const { min, max } = grenzenSpanne(grenzen, i);
  const zahl = wert === '' || wert == null ? NaN : Math.round(Number(wert));
  const neu = [...grenzen];
  neu[i] = Number.isFinite(zahl) ? Math.min(max, Math.max(min, zahl)) : grenzen[i];
  return neu;
}

/** Ein Schritt (Minus, Plus, Pfeiltasten); an der Spanne bleibt die Grenze stehen. */
export const schritt = (grenzen, i, delta) => setzeGrenze(grenzen, i, grenzen[i] + delta);

/** „bis 18 €“, „über 18 bis 30 €“, „über 60 €“ für Stufe `i` (0 bis 4). */
export function bereichText(grenzen, i) {
  if (i === 0) return `bis ${euroText(grenzen[0])}`;
  if (i >= grenzen.length) return `über ${euroText(grenzen[grenzen.length - 1])}`;
  return `über ${grenzen[i - 1]} bis ${euroText(grenzen[i])}`;
}
