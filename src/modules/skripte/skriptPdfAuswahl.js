// Mehrere Skripte als eine PDF: Gruppen je Creator und die Auswahl als PDF-Items.
// Ein Skript mit mehreren Creatorn steht in jeder ihrer Gruppen; gewählt wird das Paar
// Skript × Creator, die Creator-Karte zeigt dann genau diesen Creator.

import { skripteFuerEmpfaenger } from '../../core/anschreiben/typen/skriptEmpfaenger.js';
import { sanitizeSkriptFilename } from './SkriptPdf.js';

export const OHNE_CREATOR_LABEL = 'Ohne Creator';
const OHNE_CREATOR_KEY = 'ohne';

export function auswahlKey(skriptId, gruppenKey) {
  return `${skriptId}|${gruppenKey}`;
}

function profilName(profil) {
  return [profil?.vorname, profil?.nachname].filter(Boolean).join(' ').trim() || 'Creator';
}

function inReihenfolge(items, reihenfolge) {
  const rang = new Map((reihenfolge || []).map((id, index) => [id, index]));
  const fallback = rang.size;
  return (items || [])
    .map((item, index) => ({ item, pos: rang.has(item.id) ? rang.get(item.id) : fallback + index }))
    .sort((a, b) => a.pos - b.pos)
    .map(({ item }) => item);
}

/**
 * @param {Array} items PDF-Items aus loadSkriptPdfItems (creators je Skript)
 * @param {string[]} [reihenfolge] Skript-IDs in Tabellenreihenfolge
 * @returns {Array<{ key: string, creatorId: string|null, name: string, skripte: Array }>}
 *   Creator A–Z, Skripte ohne Creator am Ende
 */
export function pdfAuswahlGruppen(items, reihenfolge = []) {
  const gruppen = new Map();
  const ohne = [];
  const add = (key, basis, item) => {
    const gruppe = gruppen.get(key) || { key, ...basis, skripte: [] };
    gruppe.skripte.push(item);
    gruppen.set(key, gruppe);
  };
  for (const item of inReihenfolge(items, reihenfolge)) {
    const profile = (item.creators || []).filter((p) => p?.id);
    if (profile.length) {
      for (const profil of profile) {
        add(`c:${profil.id}`, { creatorId: profil.id, name: profilName(profil) }, item);
      }
      continue;
    }
    // Creator nur als Name an der Videoidee, ohne Stammdaten
    const name = String(item.creator?.name || '').trim();
    if (name) add(`n:${name.toLowerCase()}`, { creatorId: null, name }, item);
    else ohne.push(item);
  }
  const liste = [...gruppen.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
  if (ohne.length) liste.push({ key: OHNE_CREATOR_KEY, creatorId: null, name: OHNE_CREATOR_LABEL, skripte: ohne });
  return liste;
}

/** Alle Paare eines Skripts, z. B. als Vorauswahl aus dem Editor. */
export function keysFuerSkript(gruppen, skriptId) {
  return (gruppen || [])
    .filter((gruppe) => gruppe.skripte.some((s) => s.id === skriptId))
    .map((gruppe) => auswahlKey(skriptId, gruppe.key));
}

export function gewaehlteInGruppe(gruppe, gewaehlt) {
  return gruppe.skripte.filter((s) => gewaehlt.has(auswahlKey(s.id, gruppe.key)));
}

/** PDF-Items in Gruppenreihenfolge; je Creator-Gruppe mit dessen Creator-Karte. */
export function pdfItemsAusAuswahl(gruppen, gewaehlt) {
  const out = [];
  for (const gruppe of gruppen || []) {
    for (const item of gewaehlteInGruppe(gruppe, gewaehlt)) {
      const fuerCreator = gruppe.creatorId
        ? skripteFuerEmpfaenger([item], { typ: 'creator', id: gruppe.creatorId })[0]
        : item;
      if (fuerCreator) out.push(fuerCreator);
    }
  }
  return out;
}

/** "Skripte Produktion – Creator", wenn nur ein Creator gewählt ist, sonst "Skripte Produktion". */
export function pdfAuswahlDateiname(gruppen, gewaehlt, scopeName = '') {
  const mitAuswahl = (gruppen || []).filter((g) => gewaehlteInGruppe(g, gewaehlt).length);
  const einCreator = mitAuswahl.length === 1 && mitAuswahl[0].key !== OHNE_CREATOR_KEY
    ? mitAuswahl[0].name
    : '';
  const titel = [String(scopeName || '').trim(), einCreator].filter(Boolean).join(' – ');
  return sanitizeSkriptFilename(`Skripte ${titel}`.trim());
}
