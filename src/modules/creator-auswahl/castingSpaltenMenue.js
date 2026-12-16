// castingSpaltenMenue.js
// Spalten-Menü der Casting-Tabelle (Button „Spalten“ im Flow, sonst ⋯ › Tabelle anpassen).
// Name und Aktionen bleiben fest. Öffnet sofort, der frische Stand lädt im Hintergrund.
// Die Reihenfolge speichert sofort (liste.column_order plus Anker der eigenen Spalten).

import {
  DEAKTIVIERTE_SPALTEN,
  PLATTFORM_ZEILEN,
  SOURCING_SPALTEN,
  SOURCING_SPALTEN_LABELS
} from './sourcingSpaltenKatalog.js';
import { baueBeweglicheSpalten } from './sourcingSpaltenfolge.js';
import { SpaltenMenue } from '../../core/table/SpaltenMenue.js';
import { sichtbarkeitsPatch } from '../../core/table/spaltenSichtbarkeit.js';
import { entitySpaltenPflege } from '../../core/customColumns/entitySpaltenPflege.js';
import { makeCustomColumnId } from '../../core/customColumns/entityColumnUtils.js';

const FESTE_LABELS = new Map(
  SOURCING_SPALTEN
    .filter(key => SOURCING_SPALTEN_LABELS[key])
    .map(key => [key, SOURCING_SPALTEN_LABELS[key]])
);

const BRIEFING_LEER = 'Das Briefing blendet alle Plattformen dieser Spalte aus';

/** Bewegliche Spalten in Tabellenreihenfolge, eigene Spalten mit Stift. */
export function castingSpaltenEintraege({ liste, hiddenColumns = [], customColumns = null }) {
  const eigene = customColumns?.getOrderedColumns?.() || [];
  const labels = new Map(FESTE_LABELS);
  const eigeneIds = new Map();
  for (const col of eigene) {
    const id = makeCustomColumnId(col.id);
    labels.set(id, col.name);
    eigeneIds.set(id, col.id);
  }
  return baueBeweglicheSpalten({
    columnOrder: liste?.column_order,
    customColumns: eigene.map(col => ({ id: col.id, _anchor: col._anchor ?? null, name: col.name }))
  })
    .filter(id => !DEAKTIVIERTE_SPALTEN.includes(id) && labels.has(id))
    .map(id => {
      // Gemeinsame Spalte, deren Plattformzeilen das Briefing alle ausblendet:
      // die Checkbox allein macht sie nicht sichtbar
      const zeilen = PLATTFORM_ZEILEN[id];
      const briefingLeer = Boolean(zeilen) && zeilen.every(z => hiddenColumns.includes(z.key));
      return {
        id,
        label: labels.get(id),
        eigeneId: eigeneIds.get(id) || null,
        hinweis: briefingLeer ? BRIEFING_LEER : ''
      };
    });
}

export function erstelleCastingSpaltenMenue(detail) {
  return new SpaltenMenue({
    spalten: () => castingSpaltenEintraege({
      liste: detail.liste,
      hiddenColumns: detail.hiddenColumns || [],
      customColumns: detail.customColumns
    }),
    istSichtbar: (id) => !(detail.hiddenColumns || []).includes(id),
    onToggle: (id, sichtbar) => detail.saveColumnVisibility(sichtbarkeitsPatch(id, sichtbar)),
    onReihenfolge: (ids) => detail.saveColumnOrder(ids),
    pflege: detail.customColumns?.dataLoader ? entitySpaltenPflege(detail.customColumns) : null,
    onSpaltenGeaendert: () => detail.rerenderTable()
  });
}
