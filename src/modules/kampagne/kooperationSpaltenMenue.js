// kooperationSpaltenMenue.js
// Spalten-Menü der Kooperationstabelle (Button „Spalten“ in der Werkzeugleiste).
// Nr, Creator und Aktionen bleiben fest. Sichtbarkeit als Patch je Spalte (ADR 0098), eine
// Quelle je Seite (kampagneData.video_table_hidden_columns). Geschaltet wird erst, wenn der
// frische Stand geladen ist. Die Reihenfolge speichert sofort in kampagne.column_order.

import { SpaltenMenue } from '../../core/table/SpaltenMenue.js';
import { sichtbarkeitsPatch } from '../../core/table/spaltenSichtbarkeit.js';
import { ladeSichtbarkeit, toggleMitRollback } from '../../core/table/spaltenSichtbarkeitSpeichern.js';
import {
  extractCustomColumnUuid,
  getConfigurableColumns,
  isColumnPreferredVisible,
  isCustomColumnId,
  orderWithMovableSequence
} from './columns/ColumnRegistry.js';
import { CustomColumnDataLoader, reihenfolgeSpeicherbar } from './columns/CustomColumnDataLoader.js';
import { kampagneSpaltenPflege } from './columns/kampagneSpaltenPflege.js';
import { sichtbarkeitFuerTabelle, sichtbarkeitUebernehmen } from './kampagneSpaltenSichtbarkeit.js';

export function erstelleKooperationSpaltenMenue(detail) {
  const { kampagneId, store } = detail;
  const neuZeichnen = () => detail.kooperationenVideoTable?.refilter();
  let menue = null;

  const uebernehmen = (liste) => {
    const neu = Array.isArray(liste) ? liste : [];
    if (neu.join('|') !== sichtbarkeitFuerTabelle(detail).join('|')) sichtbarkeitUebernehmen(detail, neu);
    menue?.synchronisiere();
  };

  menue = new SpaltenMenue({
    spalten: () => getConfigurableColumns(store).map(col => ({
      id: col.id,
      label: col.label,
      eigeneId: isCustomColumnId(col.id) ? extractCustomColumnUuid(col.id) : null
    })),
    istSichtbar: (id) => isColumnPreferredVisible(id, sichtbarkeitFuerTabelle(detail)),

    // Bei Fehler bleiben die Schalter gesperrt: eine leere Liste darf nie gespeichert werden
    laden: async () => {
      try {
        uebernehmen(await ladeSichtbarkeit('kampagne', kampagneId));
        return true;
      } catch (error) {
        console.error('Spalten-Sichtbarkeit laden fehlgeschlagen:', error);
        window.toastSystem?.show('Spalten-Einstellungen konnten nicht geladen werden', 'error');
        return false;
      }
    },

    onToggle: (id, sichtbar) => toggleMitRollback({
      lesen: () => sichtbarkeitFuerTabelle(detail),
      setzen: uebernehmen,
      tabelle: 'kampagne',
      id: kampagneId,
      patch: sichtbarkeitsPatch(id, sichtbar)
    }),

    onReihenfolge: async (ids) => {
      if (!reihenfolgeSpeicherbar(store)) return false;
      const vorher = store.columnOrder ?? null;
      const neu = orderWithMovableSequence(store, ids);
      store.setColumnOrder(neu);
      try {
        await CustomColumnDataLoader.saveColumnOrder(kampagneId, neu);
        neuZeichnen();
        return true;
      } catch (error) {
        store.setColumnOrder(vorher);
        neuZeichnen();
        throw error;
      }
    },

    pflege: kampagneSpaltenPflege(kampagneId, store),
    onSpaltenGeaendert: neuZeichnen
  });
  menue.kampagneId = kampagneId;
  menue.store = store;
  return menue;
}

/** Klick auf „Spalten“: Menü der aktuellen Kampagne umschalten. */
export function umschalteKooperationSpaltenMenue(detail, toggle) {
  if (!(window.canFeature?.('kampagneTableLayout') ?? false)) return;
  const menue = detail.kooperationSpaltenMenue;
  if (menue && (menue.kampagneId !== detail.kampagneId || menue.store !== detail.store)) {
    menue.destroy();
    detail.kooperationSpaltenMenue = null;
  }
  detail.kooperationSpaltenMenue ||= erstelleKooperationSpaltenMenue(detail);
  detail.kooperationSpaltenMenue.umschalten(toggle);
}
