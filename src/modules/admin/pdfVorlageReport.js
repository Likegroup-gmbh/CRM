// pdfVorlageReport.js
// Panel „Auswertung“ in PDF-Vorlagen: das Report-PDF (ADR 0080) mit Beispieldaten oder einer echten
// Produktion (nur Kampagnen und Produktionen mit bestätigten Posts), Regler für die Anzahl der
// Posts und die Kacheln je Seite.

import { escapeHtml } from '../../core/format.js';
import { renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { MAX_JE_SEITE } from '../report-pdf/reportPdfSeiten.js';
import { beispielVm, ladeProduktionen, produktionVm, sucheKampagnen } from '../report-pdf/reportPdfQuelle.js';
import { erzeugeReportPdf } from '../report-pdf/reportPdfJob.js';
import { PdfVorlagePanel, kampagneOptionenHtml } from './pdfVorlagePanel.js';

const SUCHE_MS = 250;
const ANZAHL_MAX = 30;
const QUELLE_ATTR = 'data-pv-quelle';
const MAX_ATTR = 'data-pv-max';
const CPM_ATTR = 'data-pv-cpm';
const QUELLEN = [{ value: 'beispiel', label: 'Beispieldaten' }, { value: 'produktion', label: 'Produktion' }];
const MAX_OPTIONEN = [3, 4, 5, 6].map(n => ({ value: String(n), label: String(n) }));
const CPM_OPTIONEN = [{ value: 'mit', label: 'Mit' }, { value: 'ohne', label: 'Ohne' }];

export class ReportVorlage extends PdfVorlagePanel {
  constructor(host) {
    super(host);
    this.quelle = 'beispiel';
    this.anzahl = 8;
    this.maxJeSeite = MAX_JE_SEITE;
    this.mitCpm = true;
    this.kampagnen = [];
    this.kampagne = null;
    this.produktionen = [];
    this.produktionId = '';
    this._ladeId = 0;
    this._sucheId = 0;
    this._sucheTimer = null;
  }

  get hinweis() {
    return 'Vorlage des Report-PDF: Deckblatt mit den Kennzahlen, danach je bestätigtem Post eine Kachel mit Poster, gleichmäßig auf die Seiten verteilt. Den Ist-CPM (VK je 1.000 Aufrufe) gibt es nur für die Preis-Sicht, beim Export aus der Auswertung abwählbar. Die Vorlage liegt im Code (<code>src/modules/report-pdf/</code>); die Vorschau ist dasselbe HTML, das Chromium zum PDF druckt.';
  }

  beginne() {
    this.vm = beispielVm(this.anzahl, { mitCpm: this.mitCpm });
  }

  // ---------- Rendering ----------

  standHtml() {
    const n = this.vm?.kacheln.length;
    return n == null ? 'Noch keine Daten gewählt' : `<strong>${n}</strong> ${n === 1 ? 'Post' : 'Posts'} in der Vorschau`;
  }

  kopfHtml() {
    return renderSegmentSwitch({ id: 'Datenquelle', options: QUELLEN, value: this.quelle, attr: QUELLE_ATTR });
  }

  felderHtml() {
    return `
      ${this.quelle === 'beispiel' ? this.beispielHtml() : this.produktionHtml()}
      <div class="erfassen-feld">
        <span class="erfassen-feld__label">Kacheln pro Seite</span>
        ${renderSegmentSwitch({ id: 'Kacheln pro Seite', options: MAX_OPTIONEN, value: String(this.maxJeSeite), attr: MAX_ATTR })}
      </div>
      <div class="erfassen-feld">
        <span class="erfassen-feld__label">Ist-CPM</span>
        ${renderSegmentSwitch({ id: 'Ist-CPM', options: CPM_OPTIONEN, value: this.mitCpm ? 'mit' : 'ohne', attr: CPM_ATTR })}
      </div>`;
  }

  beispielHtml() {
    return `
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Anzahl Posts</span>
          <input type="number" class="form-input" min="1" max="${ANZAHL_MAX}" step="1" value="${this.anzahl}" data-pv-anzahl>
        </label>`;
  }

  produktionHtml() {
    return `
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Kampagne suchen</span>
          <input type="search" class="form-input" placeholder="Name der Kampagne" data-pv-suche>
        </label>
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Kampagne</span>
          <select class="form-input" data-pv-kampagne>${this.kampagneOptionen()}</select>
        </label>
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Produktion</span>
          <select class="form-input" data-pv-produktion${this.kampagne ? '' : ' disabled'}>${this.produktionOptionen()}</select>
        </label>`;
  }

  kampagneOptionen() {
    return kampagneOptionenHtml({ kampagnen: this.kampagnen, kampagne: this.kampagne, leer: 'Keine Kampagne mit Auswertung' });
  }

  produktionOptionen() {
    const leer = this.kampagne && !this.produktionen.length ? 'Keine Produktion' : 'Produktion wählen';
    return `<option value="">${leer}</option>${this.produktionen.map(p => `<option value="${escapeHtml(p.id)}"${p.id === this.produktionId ? ' selected' : ''}>${escapeHtml(p.name || 'Ohne Namen')}</option>`).join('')}`;
  }

  segmente() {
    return {
      [QUELLE_ATTR]: (quelle) => void this.wechsleQuelle(quelle),
      [MAX_ATTR]: (max) => {
        this.maxJeSeite = Number(max);
        this.vorschauBald();
      },
      [CPM_ATTR]: (wert) => void this.wechsleCpm(wert === 'mit')
    };
  }

  /** Beispiel neu rechnen; eine Produktion neu laden, weil auch die Poster-Links frisch sein müssen. */
  async wechsleCpm(mitCpm) {
    if (mitCpm === this.mitCpm) return;
    this.mitCpm = mitCpm;
    if (this.quelle === 'beispiel') {
      this.vm = beispielVm(this.anzahl, { mitCpm });
      this.vorschauBald();
    } else if (this.produktionId) {
      await this.ladeProduktionVm();
    }
  }

  renderOptionen() {
    return { maxJeSeite: this.maxJeSeite };
  }

  onEreignis(e) {
    const t = e.target;
    if (t.matches('[data-pv-anzahl]') && e.type === 'input') {
      const n = Math.round(Number(t.value));
      if (!(n >= 1)) return;
      this.anzahl = Math.min(n, ANZAHL_MAX);
      this.vm = beispielVm(this.anzahl, { mitCpm: this.mitCpm });
      this.vorschauBald();
    } else if (t.matches('[data-pv-suche]') && e.type === 'input') {
      clearTimeout(this._sucheTimer);
      this._sucheTimer = setTimeout(() => void this.suchen(t.value), SUCHE_MS);
    } else if (t.matches('[data-pv-kampagne]') && e.type === 'change') {
      void this.waehleKampagne(t.value);
    } else if (t.matches('[data-pv-produktion]') && e.type === 'change') {
      void this.waehleProduktion(t.value);
    }
  }

  // ---------- Daten ----------

  async wechsleQuelle(quelle) {
    if (quelle === this.quelle) return;
    this.quelle = quelle;
    this.vm = quelle === 'beispiel' ? beispielVm(this.anzahl, { mitCpm: this.mitCpm }) : null;
    this.renderFelder();
    this.vorschau();
    if (quelle === 'produktion' && !this.kampagnen.length) await this.suchen('');
  }

  async suchen(text) {
    const sucheId = ++this._sucheId;
    try {
      const kampagnen = await sucheKampagnen(text);
      if (sucheId !== this._sucheId) return;
      this.kampagnen = kampagnen;
    } catch (e) {
      console.error('❌ PDF-Vorlagen: Kampagnen nicht lesbar', e);
      this.status(`Kampagnen konnten nicht geladen werden: ${e?.message || 'Unbekannt'}`, 'fehler');
      return;
    }
    const select = this.root()?.querySelector('[data-pv-kampagne]');
    if (select) select.innerHTML = this.kampagneOptionen();
  }

  async waehleKampagne(kampagneId) {
    this.kampagne = [this.kampagne, ...this.kampagnen].find(k => k && k.id === kampagneId) || null;
    this.produktionen = [];
    this.produktionId = '';
    this.vm = null;
    this.vorschau();
    if (this.kampagne) {
      const ladeId = ++this._ladeId;
      try {
        const produktionen = await ladeProduktionen(this.kampagne);
        if (ladeId !== this._ladeId) return;
        this.produktionen = produktionen;
      } catch (e) {
        console.error('❌ PDF-Vorlagen: Produktionen nicht lesbar', e);
        this.status(`Produktionen konnten nicht geladen werden: ${e?.message || 'Unbekannt'}`, 'fehler');
      }
    }
    const select = this.root()?.querySelector('[data-pv-produktion]');
    if (select) {
      select.innerHTML = this.produktionOptionen();
      select.disabled = !this.kampagne;
    }
    if (this.produktionen.length === 1) await this.waehleProduktion(this.produktionen[0].id);
  }

  async waehleProduktion(produktionId) {
    this.produktionId = produktionId;
    const select = this.root()?.querySelector('[data-pv-produktion]');
    if (select) select.value = produktionId;
    this.vm = null;
    if (!produktionId) {
      this.vorschau();
      return;
    }
    await this.ladeProduktionVm();
  }

  /** Lädt die Produktion und holt dabei frische Poster-Links (die alten laufen nach Minuten ab). */
  async ladeProduktionVm() {
    const kampagne = this.kampagne;
    const produktion = this.produktionen.find(p => p.id === this.produktionId);
    if (!kampagne || !produktion) return null;
    const ladeId = ++this._ladeId;
    this.status('Lade Auswertung und Poster …');
    try {
      const vm = await produktionVm({ kampagne, produktion, mitCpm: this.mitCpm });
      if (ladeId !== this._ladeId) return null;
      this.vm = vm;
      this.status('');
      this.vorschau();
      return vm;
    } catch (e) {
      console.error('❌ PDF-Vorlagen: Produktion nicht lesbar', e);
      if (ladeId === this._ladeId) this.status(`Auswertung konnte nicht geladen werden: ${e?.message || 'Unbekannt'}`, 'fehler');
      return null;
    }
  }

  // ---------- PDF ----------

  async pdf(onSchritt) {
    const vm = this.quelle === 'produktion' ? await this.ladeProduktionVm() : this.vm;
    if (!vm) return 'Erst eine Produktion wählen.';
    this.status('PDF wird angelegt …');
    await erzeugeReportPdf({ vm, maxJeSeite: this.maxJeSeite, onSchritt });
  }

  stop() {
    this._ladeId += 1;
    this._sucheId += 1;
    clearTimeout(this._sucheTimer);
  }
}
