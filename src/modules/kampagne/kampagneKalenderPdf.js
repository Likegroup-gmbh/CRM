// kampagneKalenderPdf.js
// „PDF-Export“ der Kalender-Leiste (Kampagnenseite und Videos-Tab, Paper „Kampagne · 00 Übersicht · Kalender ·
// PDF-Export offen“): der Knopf öffnet ein Popover mit dem, was ins PDF kommt (Zeitraum, Produktionen, Suche,
// Videos im Zeitraum, Dateiname). „PDF erstellen“ druckt den Zeitraum so, wie er gerade zu sehen ist (Monat
// oder Woche, Mit Vorschau oder Nur Text, Suche, ausgeblendete Produktionen, Umfang), über dieselbe Strecke
// wie PDF-Vorlagen (kalenderPdfExport.js). Solange der Job läuft, ist der Knopf gesperrt.

import { exportiereKalenderPdf, kalenderDateiname, kalenderKopf } from '../kalender-pdf/kalenderPdfExport.js';
import { imZeitraum, zeitraumTitel } from '../kalender-pdf/kalenderPdfModell.js';
import { ladeKalenderKopf } from '../kalender-pdf/kalenderPdfQuelle.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { oeffneLeistenPopover } from './kampagneKalenderPopover.js';

const LABEL = 'PDF-Export';
const LABEL_LAEUFT = 'PDF wird erstellt …';
const TITEL_ID = 'kk-pdf-titel';
const HINWEIS = 'Creator-Bilder sind immer dabei, Vorschaubilder nur in der Wochenansicht mit „Mit Vorschau“. Videos ohne Posting-Datum fehlen.';

const toast = (type, text) => window.toastSystem?.show?.(text, type);

/** Seiten-Button (Ghost) ganz rechts in der Leiste. */
export function pdfExportHtml() {
  return renderSeitenButton({
    icon: 'herunterladen', label: LABEL, title: 'Kalender als PDF exportieren',
    attrs: { 'data-kk-pdf': '', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }
  });
}

function produktionenWert(produktionen, ausgeblendet) {
  const n = produktionen.length;
  const an = produktionen.filter(p => !ausgeblendet.has(p.id)).length;
  return an === n ? `Alle ${n} sichtbar` : `${an} von ${n} sichtbar`;
}

const zeileHtml = (label, wert, attr = '') => `
  <div class="kk-pdf__zeile"><dt>${label}</dt><dd${attr}>${esc(wert)}</dd></div>`;

function popoverHtml(ansicht, modell) {
  const zeitraum = `${zeitraumTitel(ansicht.modus, ansicht.anker)} · ${ansicht.modus === 'woche' ? 'Woche' : 'Monat'}`;
  return `
    <div class="kk-popover__kopf">
      <div class="kk-popover__titelblock">
        <h3 class="kk-popover__titel" id="${TITEL_ID}">Kalender als PDF exportieren</h3>
        <p class="kk-popover__text">Das PDF zeigt genau das, was du gerade siehst.</p>
      </div>
    </div>
    <dl class="kk-pdf__werte">
      ${zeileHtml('Zeitraum', zeitraum)}
      ${zeileHtml('Produktionen', produktionenWert(modell.produktionen, ansicht.ausgeblendet))}
      ${zeileHtml('Suche', ansicht.suche ? `„${ansicht.suche}“` : '–')}
      ${zeileHtml('Videos im PDF', `${imZeitraum(modell, ansicht).length} geplant`)}
    </dl>
    <p class="kk-pdf__hinweis">${icon('information-circle')}<span>${esc(HINWEIS)}</span></p>
    <div class="kk-popover__fuss">
      <span class="kk-pdf__datei" data-kk-pdf-datei></span>
      ${renderSeitenButton({ icon: 'herunterladen', label: 'PDF erstellen', variant: 'main', attrs: { 'data-kk-pdf-erstellen': '' } })}
    </div>`;
}

export function installKalenderPdf(proto) {
  Object.assign(proto, {
    _bindePdf() {
      this.pdfBtn = this.pane.querySelector('[data-kk-pdf]');
      this.pdfBtn?.addEventListener('click', () => {
        if (this.pdfPop) this._schliessePdf();
        else this._oeffnePdf();
      }, { signal: this.abort.signal });
    },

    /** Stand beim Öffnen bzw. Klick: Blättern während des Jobs ändert das PDF nicht mehr. */
    _pdfAnsicht() {
      return {
        modus: this.modus,
        anker: this.grid.anchor,
        dichte: this.dichte,
        suche: this.suche,
        ausgeblendet: new Set(this.ausgeblendet)
      };
    },

    _oeffnePdf() {
      if (this.pdfLaeuft || !this.grid) return;
      if (this.rows === null) {
        toast('info', 'Der Kalender lädt noch.');
        return;
      }
      this._schliesseWeitere();
      this._schliesseProduktionen?.();
      const ansicht = this._pdfAnsicht();
      this.pdfPop = oeffneLeistenPopover({
        pane: this.pane,
        knopf: this.pdfBtn,
        klasse: 'kk-popover--pdf',
        titelId: TITEL_ID,
        html: popoverHtml(ansicht, this.modell),
        ausrichtung: 'rechts',
        onZu: () => { this.pdfPop = null; }
      });
      const { el } = this.pdfPop;
      el.querySelector('[data-kk-pdf-erstellen]').addEventListener('click', () => {
        this._schliessePdf();
        void this.exportierePdf();
      });
      this._zeigeDateiname(el, ansicht);
    },

    _schliessePdf() {
      this.pdfPop?.schliesse();
    },

    async _zeigeDateiname(el, ansicht) {
      const feld = el.querySelector('[data-kk-pdf-datei]');
      try {
        const { kampagne } = await this._pdfKampagne();
        const { titel } = kalenderKopf(this._pdfUmfang(kampagne, this.scope?.()));
        const name = kalenderDateiname({ titel, zeitraum: zeitraumTitel(ansicht.modus, ansicht.anker) });
        feld.textContent = name;
        feld.title = name;
      } catch {
        feld.textContent = '';
      }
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
      if (this.pdfLaeuft || !this.grid || this.rows === null) return;
      const modell = this.modell;
      const scope = this.scope?.();
      const ansicht = this._pdfAnsicht();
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
