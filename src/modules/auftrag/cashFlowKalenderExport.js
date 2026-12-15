// cashFlowKalenderExport.js
// Export des Cashflow-Kalenders (CSV mit Semikolon, XLSX). Der Button sitzt in der Werkzeugleiste der Seite.

import { tableExport } from '../../core/TableExport.js';

export function installCashFlowExport(proto) {
  proto.getExportColumns = function() {
    return [
      { key: 'unternehmen', label: 'Unternehmen' },
      { key: 'marke', label: 'Marke' },
      ...this.months.map((m, i) => ({ key: `month_${i}`, label: m, type: 'currency' })),
      { key: 'total', label: 'Gesamt', type: 'currency' },
      ...(this.showNichtVerteilt() ? [{ key: 'nicht_verteilt', label: 'Nicht verteilt', type: 'currency' }] : [])
    ];
  };

  proto.prepareExportData = function() {
    const rows = this.groupedData.map(group => {
      const row = {
        unternehmen: group.unternehmen?.firmenname || 'Unbekannt',
        marke: group.marke?.markenname || '',
        total: group.months.reduce((sum, m) => sum + m.total, 0),
        nicht_verteilt: group.nichtVerteilt
      };
      group.months.forEach((month, i) => {
        row[`month_${i}`] = month.total;
      });
      return row;
    });

    const { monthTotals, grandTotal } = this.sumMonths('total');
    const sumRow = {
      unternehmen: 'SUMME',
      marke: '',
      total: grandTotal,
      nicht_verteilt: this.sumNichtVerteilt()
    };
    monthTotals.forEach((total, i) => {
      sumRow[`month_${i}`] = total;
    });
    rows.push(sumRow);

    return rows;
  };

  proto.handleExport = async function(format) {
    try {
      window.toastSystem?.show('Export wird vorbereitet...', 'info');

      const data = this.prepareExportData();
      const columns = this.getExportColumns();
      const filename = `cashflow_${this.currentYear}_${new Date().toISOString().split('T')[0]}`;

      if (format === 'csv') {
        tableExport.exportToCSV(data, columns, filename);
      } else {
        tableExport.exportToXLSX(data, columns, filename);
      }

      window.toastSystem?.show(`${data.length} Zeilen exportiert`, 'success');
    } catch (error) {
      console.error('❌ Export fehlgeschlagen:', error);
      window.toastSystem?.show('Export fehlgeschlagen', 'error');
    }
  };

  proto.bindExportEvents = function() {
    tableExport.bindExportEvents('cashflow', (format) => this.handleExport(format));
  };
}
