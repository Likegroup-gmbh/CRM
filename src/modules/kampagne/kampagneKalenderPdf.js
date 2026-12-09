// kampagneKalenderPdf.js
// Button „PDF-Export“ der Kalender-Leiste (Kampagnenseite und Videos-Tab): druckt den Zeitraum so, wie er
// gerade zu sehen ist (Monat oder Woche, Karten oder Kompakt, Suche, ausgeblendete Produktionen, Umfang),
// über dieselbe Strecke wie PDF-Vorlagen (kalenderPdfExport.js). Solange der Job läuft, ist der Button gesperrt.

import { exportiereKalenderPdf, kalenderKopf } from '../kalender-pdf/kalenderPdfExport.js';
import { ladeKalenderKopf } from '../kalender-pdf/kalenderPdfQuelle.js';

const LABEL = 'PDF-Export';
const LABEL_LAEUFT = 'PDF wird erstellt …';

const toast = (type, text) => window.toastSystem?.show?.(text, type);

export function installKalenderPdf(proto) {
  Object.assign(proto, {
    _bindePdf() {
      this.pdfBtn = this.pane.querySelector('[data-kk-pdf]');
      this.pdfBtn?.addEventListener('click', () => void this.exportierePdf(), { signal: this.abort.signal });
    },

    _pdfButton(laeuft) {
      if (!this.pdfBtn) return;
      this.pdfBtn.disabled = laeuft;
      this.pdfBtn.setAttribute('aria-busy', String(laeuft));
      const label = this.pdfBtn.querySelector('span');
      if (label) label.textContent = laeuft ? LABEL_LAEUFT : LABEL;
    },

    /** Kampagne und Kundenlogo einmal je Kalender; ein Fehlschlag wird beim nächsten Klick neu versucht. */
    _pdfKampagne() {
      this._pdfKopf ||= ladeKalenderKopf(this.kampagneId).catch((err) => {
        this._pdfKopf = null;
        throw err;
      });
      return this._pdfKopf;
    },

    /** Umfang „Linie“ bzw. „Produktion“ im Videos-Tab: deren Name als Titel, sonst die Kampagne. */
    _pdfUmfang(kampagne, scope) {
      if (scope?.umfang !== 'auswahl' || !scope.produktionId) return { kampagne };
      const produktion = (this.produktionen || []).find(p => p.id === scope.produktionId) || null;
      return { kampagne, produktion, linie: scope.linieName || '' };
    },

    async exportierePdf() {
      if (this.pdfLaeuft || !this.grid) return;
      if (this.rows === null) {
        toast('info', 'Der Kalender lädt noch.');
        return;
      }
      // Stand beim Klick: Blättern während des Jobs ändert das PDF nicht mehr
      const modell = this.modell;
      const scope = this.scope?.();
      const ansicht = {
        modus: this.modus,
        anker: this.grid.anchor,
        dichte: this.dichte,
        suche: this.suche,
        ausgeblendet: new Set(this.ausgeblendet)
      };
      this.pdfLaeuft = true;
      this._pdfButton(true);
      try {
        const { kampagne, kunde } = await this._pdfKampagne();
        await exportiereKalenderPdf({ modell, ansicht, kopf: kalenderKopf(this._pdfUmfang(kampagne, scope)), kunde });
      } catch (err) {
        console.error('Kalender: PDF-Export fehlgeschlagen', err);
        if (!this.destroyed) toast('error', `Kalender-PDF fehlgeschlagen: ${err?.message || 'Unbekannt'}`);
      } finally {
        this.pdfLaeuft = false;
        if (!this.destroyed) this._pdfButton(false);
      }
    }
  });
}
