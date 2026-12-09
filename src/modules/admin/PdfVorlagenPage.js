// PdfVorlagenPage.js
// PDF-Vorlagen im Accounting-Bereich (nur Admins, ADR 0080): zeigt eine Vorlage aus
// src/modules/report-pdf/pdfVorlagen.js mit Beispieldaten oder echten Daten und erzeugt probeweise
// das PDF über report-pdf-background. Der Umschalter „Vorlage“ wählt sie (URL ?vorlage=kalender);
// Felder, Daten und PDF-Auftrag bringt je Vorlage ein Panel (pdfVorlageReport.js,
// pdfVorlageKalender.js), die Seite rendert nur die Vorschau. Die Vorlagen selbst sind Code;
// im Dev-Server tauscht HMR sie ohne Neuladen der Seite aus.

import { navMark } from '../../core/dev/navTrace.js';
import { bindSegmentSwitches, renderSegmentSwitch, syncSegmentThumbs } from '../../core/components/SegmentSwitch.js';
import { bindeErfassenHoehe } from '../auswertung/auswertungErfassenHoehe.js';
import { setBusy } from './medienablageFormat.js';
import { PDF_VORLAGEN, STANDARD_VORLAGE, pdfVorlage } from '../report-pdf/pdfVorlagen.js';
import { schriftCss } from '../report-pdf/reportPdfStil.js';
import { SCHRITTE } from '../report-pdf/reportPdfJob.js';
import { ReportVorlage } from './pdfVorlageReport.js';
import { KalenderVorlage } from './pdfVorlageKalender.js';

const SCHRIFT_CSS = schriftCss({
  latin: new URL('../../../assets/fonts/geist-latin-wght-normal.woff2', import.meta.url).href,
  latinExt: new URL('../../../assets/fonts/geist-latin-ext-wght-normal.woff2', import.meta.url).href
});

const MM_PX = 96 / 25.4;
// Seite 297 mm plus 2 × 8 mm Rand der Bildschirm-Vorschau (pdfRahmen.js, @media screen)
const VORSCHAU_BREITE_PX = Math.ceil((297 + 16) * MM_PX);
const VORSCHAU_MS = 120;
const VORLAGE_ATTR = 'data-pv-vorlage';
const PANELS = { report: ReportVorlage, kalender: KalenderVorlage };
const VORLAGEN = Object.keys(PANELS).map(id => ({ value: id, label: PDF_VORLAGEN[id].label }));

let holeVorlage = pdfVorlage;
let aktiveSeite = null;

export function vorlageAusUrl(search) {
  const id = new URLSearchParams(search || '').get('vorlage');
  return id && Object.hasOwn(PANELS, id) ? id : STANDARD_VORLAGE;
}

function vorlageInUrl(id) {
  if (!window.history?.replaceState) return;
  const p = new URLSearchParams(window.location.search);
  if (id === STANDARD_VORLAGE) p.delete('vorlage');
  else p.set('vorlage', id);
  const qs = p.toString();
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
}

export class PdfVorlagenPage {
  constructor() {
    this.vorlage = vorlageAusUrl(window.location?.search);
    this.panels = Object.fromEntries(Object.entries(PANELS).map(([id, Panel]) => [id, new Panel(this)]));
    this._busy = false;
    this._timer = null;
    this._handler = null;
    this._resize = null;
    this._loese = [];
    this.ready = Promise.resolve();
  }

  /** Panel der gewählten Vorlage. */
  get panel() {
    return this.panels[this.vorlage];
  }

  async init() {
    aktiveSeite = this;
    this.panel.start();
    this.render();
    this.bindEvents();
    navMark('render:done');
    this.aktualisiereVorschau();
  }

  root() {
    return window.content?.querySelector('[data-pv-page]') || null;
  }

  // ---------- Rendering ----------

  render() {
    const label = PDF_VORLAGEN[this.vorlage].label;
    window.setContentSafely(window.content, `
      <div class="admin-page pv-page" data-pv-page>
        <div class="admin-header">
          ${renderSegmentSwitch({ id: 'Vorlage', label: 'Vorlage', options: VORLAGEN, value: this.vorlage, attr: VORLAGE_ATTR })}
          <p class="admin-hint" data-pv-hinweis>${this.panel.hinweis}</p>
        </div>
        <div class="erfassen">
          <aside class="erfassen-liste">
            <div class="erfassen-liste__kopf" data-pv-kopf>${this.kopfHtml()}</div>
            <div class="erfassen-felder" data-pv-felder>${this.panel.felderHtml()}</div>
            <footer class="erfassen-aktionen">
              <p class="erfassen-hinweis" data-pv-status role="status" hidden></p>
              <div class="erfassen-aktionen__rechts">
                <button type="button" class="mdc-btn mdc-btn--create" data-pv-pdf>PDF erzeugen</button>
              </div>
            </footer>
          </aside>
          <section class="erfassen-pruefung" aria-label="Vorschau ${label}" data-pv-pruefung>
            <div class="erfassen-buehne">
              <div class="pv-huelle" data-pv-buehne>
                <iframe data-pv-vorschau title="Vorschau ${label}" style="width: ${VORSCHAU_BREITE_PX}px"></iframe>
              </div>
            </div>
          </section>
        </div>
      </div>
    `);
  }

  kopfHtml() {
    return `
              <p class="erfassen-liste__stand" data-pv-stand>${this.panel.standHtml()}</p>
              ${this.panel.kopfHtml()}`;
  }

  /** Thumbs aller Umschalter des Panels nach neuem Markup an ihre Auswahl setzen. */
  syncThumbs(el) {
    Object.keys(this.panel.segmente()).forEach(attr => syncSegmentThumbs(el, { attr }));
  }

  renderFelder() {
    const ziel = this.root()?.querySelector('[data-pv-felder]');
    if (!ziel) return;
    ziel.innerHTML = this.panel.felderHtml();
    this.syncThumbs(ziel);
  }

  /** Nach dem Wechsel der Vorlage: Hinweis, Kopf und Felder des neuen Panels. */
  renderPanel() {
    const root = this.root();
    if (!root) return;
    const label = PDF_VORLAGEN[this.vorlage].label;
    root.querySelector('[data-pv-hinweis]').innerHTML = this.panel.hinweis;
    root.querySelector('[data-pv-kopf]').innerHTML = this.kopfHtml();
    root.querySelector('[data-pv-pruefung]').setAttribute('aria-label', `Vorschau ${label}`);
    root.querySelector('[data-pv-vorschau]').title = `Vorschau ${label}`;
    this.syncThumbs(root.querySelector('[data-pv-kopf]'));
    this.renderFelder();
  }

  status(text, art = '') {
    const el = this.root()?.querySelector('[data-pv-status]');
    if (!el) return;
    el.textContent = text || '';
    el.dataset.art = art;
    el.hidden = !text;
    el.setAttribute('role', art === 'fehler' ? 'alert' : 'status');
  }

  wechsleVorlage(id) {
    if (id === this.vorlage || !Object.hasOwn(PANELS, id)) return;
    this.vorlage = id;
    vorlageInUrl(id);
    this.status('');
    this.panel.start();
    this.renderPanel();
    this.aktualisiereVorschau();
  }

  // ---------- Vorschau ----------

  aktualisiereVorschau() {
    const iframe = this.root()?.querySelector('[data-pv-vorschau]');
    if (!iframe) return;
    const stand = this.root().querySelector('[data-pv-stand]');
    if (stand) stand.innerHTML = this.panel.standHtml();
    const { vm } = this.panel;
    if (!vm) {
      iframe.srcdoc = '';
      return;
    }
    iframe.onload = () => this.einpassen();
    iframe.srcdoc = holeVorlage(this.vorlage).render(vm, { ...this.panel.renderOptionen(), fontCss: SCHRIFT_CSS });
  }

  vorschauBald() {
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.aktualisiereVorschau(), VORSCHAU_MS);
  }

  /** iframe in natürlicher Größe, per transform auf die Breite der Bühne verkleinert. */
  einpassen() {
    const buehne = this.root()?.querySelector('[data-pv-buehne]');
    const iframe = buehne?.querySelector('[data-pv-vorschau]');
    const doc = iframe?.contentDocument?.documentElement;
    if (!doc) return;
    // scrollHeight ist nie kleiner als das iframe selbst: erst zusammenziehen, dann messen
    iframe.style.height = '0px';
    const hoehe = doc.scrollHeight;
    const faktor = Math.min(1, buehne.clientWidth / VORSCHAU_BREITE_PX);
    iframe.style.height = `${hoehe}px`;
    iframe.style.transform = `scale(${faktor})`;
    buehne.style.height = `${Math.ceil(hoehe * faktor)}px`;
  }

  // ---------- PDF ----------

  async pdfErzeugen(button) {
    if (this._busy) return;
    this._busy = true;
    setBusy(button, true);
    const panel = this.panel;
    try {
      const fehlt = await panel.pdf((schritt) => panel.status(SCHRITTE[schritt] || 'PDF wird erzeugt …'));
      if (fehlt) panel.status(fehlt, 'fehler');
      else panel.status('PDF heruntergeladen.', 'ok');
    } catch (e) {
      console.error('❌ PDF-Vorlagen: PDF fehlgeschlagen', e);
      panel.status(`PDF fehlgeschlagen: ${e?.message || 'Unbekannt'}`, 'fehler');
    } finally {
      this._busy = false;
      setBusy(button, false);
    }
  }

  // ---------- Events ----------

  bindEvents() {
    if (this._handler) return;
    this._handler = (e) => {
      const root = this.root();
      if (!root?.contains(e.target)) return;
      const pdf = e.type === 'click' && e.target.closest('[data-pv-pdf]');
      if (pdf) void this.pdfErzeugen(pdf);
      else this.panel.onEreignis(e);
    };
    ['click', 'input', 'change'].forEach(typ => document.addEventListener(typ, this._handler));
    this._resize = () => this.einpassen();
    window.addEventListener('resize', this._resize);
    const root = this.root();
    const panelSchalter = Object.values(this.panels).flatMap(panel => Object.entries(panel.segmente()).map(([attr, handler]) => (
      bindSegmentSwitches(root, (_id, wert) => { if (this.panel === panel) handler(wert); }, { attr })
    )));
    this._loese = [
      bindSegmentSwitches(root, (_id, id) => this.wechsleVorlage(id), { attr: VORLAGE_ATTR }),
      ...panelSchalter,
      bindeErfassenHoehe(root, { inhalt: root })
    ];
  }

  destroy() {
    Object.values(this.panels).forEach(panel => panel.stop());
    clearTimeout(this._timer);
    if (this._handler) {
      ['click', 'input', 'change'].forEach(typ => document.removeEventListener(typ, this._handler));
      this._handler = null;
    }
    if (this._resize) window.removeEventListener('resize', this._resize);
    this._resize = null;
    this._loese.forEach(loese => loese());
    this._loese = [];
    if (aktiveSeite === this) aktiveSeite = null;
  }
}

if (import.meta.hot) {
  // Ändert sich nur das CSS, kommt die neu geladene Registry über die erste Position
  import.meta.hot.accept(['../report-pdf/pdfVorlagen.js', '../report-pdf/reportPdfStil.js'], ([mod]) => {
    if (mod?.pdfVorlage) holeVorlage = mod.pdfVorlage;
    aktiveSeite?.aktualisiereVorschau();
  });
}
