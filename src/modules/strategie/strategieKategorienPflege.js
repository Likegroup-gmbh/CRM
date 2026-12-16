// strategieKategorienPflege.js
// Kategorienpflege des Konzepts für das KategorienMenue. Die Liste liegt kommagetrennt in
// strategie.teilbereich, das Video trägt den Namen in strategie_item.teilbereich.
// Lokaler Stand wird erst nach dem Schreiben angepasst.

import { strategieService } from './StrategieService.js';
import { OHNE_KATEGORIE, reorderStrategieItemsByKategorien } from './strategieGruppen.js';

const normalisiert = (name) => String(name || '').trim().toLowerCase();

/** @returns {string|null} Fehlertext oder null */
export function pruefeStrategieKategorie(name, vorhandene, { ausser = null } = {}) {
  const wert = String(name || '').trim();
  if (!wert) return 'Bitte Kategorie-Name eingeben';
  if (wert.includes(',')) return 'Kommas sind im Kategorienamen nicht erlaubt';
  if (normalisiert(wert) === normalisiert(OHNE_KATEGORIE)) return `"${wert}" ist ein reservierter Name`;
  const doppelt = vorhandene.some(k => normalisiert(k) === normalisiert(wert) && normalisiert(k) !== normalisiert(ausser));
  return doppelt ? 'Diese Kategorie existiert bereits' : null;
}

async function speichereTeilbereiche(detail, kategorien) {
  const teilbereich = kategorien.length ? kategorien.join(', ') : null;
  await strategieService.updateStrategie(detail.strategieId, { teilbereich });
  detail.strategie.teilbereich = teilbereich;
}

async function setzeTeilbereich(detail, alt, neu) {
  const betroffen = (detail.items || []).filter(item => item.teilbereich === alt);
  await Promise.all(betroffen.map(item => strategieService.updateStrategieItem(item.id, { teilbereich: neu })));
  betroffen.forEach(item => { item.teilbereich = neu; });
}

/** @returns {import('../../core/table/KategorienMenue.js').KategorienPflege} */
export function strategieKategorienPflege(detail) {
  const kategorien = () => detail.getTeilbereicheFromStrategie();
  return {
    kategorien,
    loeschHinweis: 'Videos darin landen in „Ohne Kategorie“.',
    pruefe: (name, opts) => pruefeStrategieKategorie(name, kategorien(), opts),
    async anlegen(name) {
      await speichereTeilbereiche(detail, [...kategorien(), name]);
    },
    async umbenennen(alt, neu) {
      await speichereTeilbereiche(detail, kategorien().map(k => (k === alt ? neu : k)));
      await setzeTeilbereich(detail, alt, neu);
    },
    async loeschen(name) {
      await speichereTeilbereiche(detail, kategorien().filter(k => k !== name));
      await setzeTeilbereich(detail, name, null);
    },
    async sortieren(namen) {
      await speichereTeilbereiche(detail, namen);
      const sortiert = reorderStrategieItemsByKategorien(detail.items || [], namen);
      if (!sortiert.length) return;
      await strategieService.updateItemsSortierungWithTeilbereich(sortiert);
      detail.items = sortiert;
    }
  };
}
