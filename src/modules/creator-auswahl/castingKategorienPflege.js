// castingKategorienPflege.js
// Kategorienpflege des Castings für das KategorienMenue. Die Liste liegt kommagetrennt in
// creator_auswahl.teilbereich, der Eintrag trägt den Namen in creator_auswahl_items.kategorie
// (ADR 0049). Lokaler Stand wird erst nach dem Schreiben angepasst.

import { creatorAuswahlService } from './CreatorAuswahlService.js';
import { pruefeKategorieName, reorderCastingItemsByKategorien, serializeTeilbereiche } from './castingKategorien.js';

async function speichereTeilbereiche(detail, kategorien) {
  const teilbereich = serializeTeilbereiche(kategorien);
  await creatorAuswahlService.updateListe(detail.listeId, { teilbereich });
  detail.liste.teilbereich = teilbereich;
}

async function setzeKategorie(detail, alt, neu) {
  const betroffen = (detail.items || []).filter(item => item.kategorie === alt);
  if (!betroffen.length) return;
  await creatorAuswahlService.updateItemsGroup(betroffen.map(item => item.id), { kategorie: neu });
  betroffen.forEach(item => { item.kategorie = neu; });
}

/** @returns {import('../../core/table/KategorienMenue.js').KategorienPflege} */
export function castingKategorienPflege(detail) {
  const kategorien = () => detail.getTeilbereiche();
  return {
    kategorien,
    loeschHinweis: 'Creator darin landen in „Ohne Kategorie“.',
    pruefe: (name, { ausser = null } = {}) => pruefeKategorieName(name, kategorien(), { ausser }),
    async anlegen(name) {
      await speichereTeilbereiche(detail, [...kategorien(), name]);
    },
    async umbenennen(alt, neu) {
      await speichereTeilbereiche(detail, kategorien().map(k => (k === alt ? neu : k)));
      await setzeKategorie(detail, alt, neu);
    },
    async loeschen(name) {
      await speichereTeilbereiche(detail, kategorien().filter(k => k !== name));
      await setzeKategorie(detail, name, null);
    },
    async sortieren(namen) {
      await speichereTeilbereiche(detail, namen);
      const sortiert = reorderCastingItemsByKategorien(detail.items || [], namen);
      if (!sortiert.length) return;
      await creatorAuswahlService.updateItemsSortierungWithKategorie(sortiert);
      detail.items = sortiert;
    }
  };
}
