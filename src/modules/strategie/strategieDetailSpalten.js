// strategieDetailSpalten.js
// Sichtbarkeit und Reihenfolge der Konzept-Spalten als Mixin für StrategieDetail.
// Sichtbarkeit speichert je Schalter einen Patch per RPC (ADR 0098).

import { strategieService } from './StrategieService.js';
import { erstelleKonzeptSpaltenMenue } from './konzeptSpaltenMenue.js';
import { menuAnker, offenesMenuPortal } from '../../core/actions/menuPortal.js';
import { buildColumnContext } from './strategieColumns.js';
import { hatEigeneReihenfolge, uebernehmeEigeneReihenfolge } from './strategieSpaltenfolge.js';
import { isCustomColumnId, makeCustomColumnId } from '../../core/customColumns/entityColumnUtils.js';
import { ladeSichtbarkeit, toggleMitRollback } from '../../core/table/spaltenSichtbarkeitSpeichern.js';

export function installStrategieSpalten(proto) {
  proto._spaltenUebernehmen = function (liste) {
    const neu = Array.isArray(liste) ? liste : [];
    if (neu.join('|') === this.hiddenColumns.join('|')) return;
    this.hiddenColumns = neu;
    if (this.strategie) this.strategie.hidden_columns = neu;
    this._spaltenMenue?.synchronisiere();
    this.rerenderItemsTable();
  };

  proto.saveColumnVisibility = function (patch) {
    return toggleMitRollback({
      lesen: () => this.hiddenColumns,
      setzen: (liste) => this._spaltenUebernehmen(liste),
      tabelle: 'strategie',
      id: this.strategieId,
      patch
    });
  };

  proto.saveColumnOrder = async function (order) {
    await strategieService.updateStrategie(this.strategieId, { column_order: order });
    this.columnOrder = order;
    if (this.strategie) this.strategie.column_order = order;
    const eigene = (order || []).filter(id => isCustomColumnId(id));
    if (this.customColumns) this.customColumns.order = eigene;
    if (!eigene.length || !this.customColumns?.dataLoader) return;
    try {
      await this.customColumns.dataLoader.saveColumnOrder(eigene);
    } catch (error) {
      console.error('Eigene Spaltenreihenfolge speichern fehlgeschlagen:', error);
    }
  };

  /** Kopf-Griff einer eigenen Spalte: Plaetze in der gespeicherten Folge nachziehen. */
  proto.applyCustomColumnReorder = async function () {
    if (!hatEigeneReihenfolge(this.columnOrder) || !this.customColumns?.getOrderedColumns) return;
    const eigene = this.customColumns.getOrderedColumns().map(col => makeCustomColumnId(col.id));
    const next = uebernehmeEigeneReihenfolge(this.columnOrder, eigene);
    if (next.join('|') === this.columnOrder.join('|')) return;
    await strategieService.updateStrategie(this.strategieId, { column_order: next });
    this.columnOrder = next;
    if (this.strategie) this.strategie.column_order = next;
  };

  /** „Spalten“ umschalten. Neu gebaut bei jedem Öffnen, damit neue eigene Spalten erscheinen. */
  proto.zeigeSpaltenMenue = function (button) {
    const anker = menuAnker(button);
    if (this._spaltenMenue?.istOffen() && offenesMenuPortal(anker) === this._spaltenMenue.portal) {
      this._spaltenMenue.schliesse();
      return;
    }
    const menue = erstelleKonzeptSpaltenMenue(this);
    this._spaltenMenue = menue;
    menue.oeffne(anker);
    ladeSichtbarkeit('strategie', this.strategieId)
      .then(liste => { if (this._spaltenMenue === menue) this._spaltenUebernehmen(liste); })
      .catch(error => console.warn('Spalten-Sichtbarkeit neu laden fehlgeschlagen:', error));
  };

  /** Default-Sichtbarkeit von Spalten, die vom Konzept abhaengen (Funnel-Stufe, Persona). */
  proto.columnContext = function () {
    return buildColumnContext(this.strategie, this.items);
  };
}
