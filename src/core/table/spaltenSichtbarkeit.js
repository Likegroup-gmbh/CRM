// Spalten-Sichtbarkeit der Tabellen (ADR 0098).
// Je Datensatz liegt eine Liste: `key` heißt ausgeblendet, `show:key` eingeblendet.
// Ein Eintrag schlägt immer den Standard aus dem Code. Der Standard gilt nur für Spalten,
// die nie umgeschaltet wurden, deshalb dürfen sich Standards bestehender Spalten nicht ändern
// (SpaltenStandardsEingefroren.test.js).

export const SHOW_PREFIX = 'show:';

export function showKey(key) {
  return `${SHOW_PREFIX}${key}`;
}

export function istSichtbar(liste, key, standardSichtbar = true) {
  const eintraege = Array.isArray(liste) ? liste : [];
  if (eintraege.includes(key)) return false;
  if (eintraege.includes(showKey(key))) return true;
  return standardSichtbar;
}

/** Änderung für genau eine Spalte, so wie sie die RPC spalten_sichtbarkeit_patchen erwartet. */
export function sichtbarkeitsPatch(key, sichtbar) {
  return {
    entfernen: [key, showKey(key)],
    hinzufuegen: [sichtbar ? showKey(key) : key]
  };
}

/** Wendet einen Patch lokal an, mit derselben Logik wie die RPC. */
export function wendePatchAn(liste, patch) {
  const hinzufuegen = patch?.hinzufuegen || [];
  const weg = new Set([...(patch?.entfernen || []), ...hinzufuegen]);
  const bisher = Array.isArray(liste) ? liste : [];
  return [...bisher.filter(eintrag => !weg.has(eintrag)), ...hinzufuegen];
}

export function setzeSichtbar(liste, key, sichtbar) {
  return wendePatchAn(liste, sichtbarkeitsPatch(key, sichtbar));
}
