// pdfVorlageKalender.js
// Panel „Kalender“ in PDF-Vorlagen: das Kalender-PDF mit Beispieldaten oder dem Kalender einer
// echten Kampagne, über alle Produktionen (Sicht „Kalender“ der Kampagnenseite) oder für eine
// Produktion (Kalender im Videos-Tab). Ansicht Monat oder Woche, in der Woche Karten oder Kompakt,
// Zeitraum mit Zurück und Weiter wie im Kalender.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { BEISPIEL_ANKER, kalenderBeispiel } from '../kalender-pdf/kalenderPdfBeispiel.js';
import { druckeKalenderPdf, kalenderKopf, mitPostern } from '../kalender-pdf/kalenderPdfExport.js';
import { imZeitraum, kalenderPdfVm, startAnker, verschiebeAnker, zeitraumTitel } from '../kalender-pdf/kalenderPdfModell.js';
import { kalenderModellFuer, kalenderPosterLinks, ladeKalenderDaten, sucheKalenderKampagnen } from '../kalender-pdf/kalenderPdfQuelle.js';
import { PdfVorlagePanel, kampagneOptionenHtml } from './pdfVorlagePanel.js';

const SUCHE_MS = 250;
const ANZAHL_MAX = 80;
const QUELLE_ATTR = 'data-pk-quelle';
const MODUS_ATTR = 'data-pk-modus';
const DICHTE_ATTR = 'data-pk-dichte';
const QUELLEN = [{ value: 'beispiel', label: 'Beispieldaten' }, { value: 'kampagne', label: 'Kampagne' }];
const MODI = [{ value: 'monat', label: 'Monat' }, { value: 'woche', label: 'Woche' }];
const DICHTEN = [{ value: 'karten', label: 'Karten' }, { value: 'kompakt', label: 'Kompakt' }];

const anzahlIn = (vm) => (vm?.wochen || []).flat().reduce((n, tag) => n + tag.eintraege.length, 0);

export class KalenderVorlage extends PdfVorlagePanel {
  constructor(host) {
    super(host);
    this.quelle = 'beispiel';
    this.anzahl = 24;
    this.modus = 'monat';
    this.dichte = 'karten';
    this.anker = BEISPIEL_ANKER;
    this.beispiel = null;
    this.kampagnen = [];
    this.kampagne = null;
    this.daten = null;
    this.produktionId = '';
    this.modell = null;
    this.posterUrls = new Map();
    this._ladeId = 0;
    this._sucheId = 0;
    this._posterId = 0;
    this._sucheTimer = null;
  }

  get hinweis() {
    return 'Vorlage des Kalender-PDF: der Zeitraum der Kalenderansicht, im Monat kompakt, in der Woche als Karten mit Poster oder kompakt. Jedes Video steht in seiner Tageszelle, volle Wochen werden höher, und wird es zu viel für eine Seite, läuft das Raster auf weiteren Seiten weiter. Die Vorlage liegt im Code (<code>src/modules/kalender-pdf/</code>).';
  }

  beginne() {
    this.beispiel = kalenderBeispiel(this.anzahl);
    this.baue();
  }

  // ---------- Rendering ----------

  standHtml() {
    if (!this.vm) return 'Noch keine Daten gewählt';
    const n = anzahlIn(this.vm);
    return `<strong>${n}</strong> ${n === 1 ? 'Video' : 'Videos'} im Zeitraum`;
  }

  kopfHtml() {
    return renderSegmentSwitch({ id: 'Datenquelle', options: QUELLEN, value: this.quelle, attr: QUELLE_ATTR });
  }

  felderHtml() {
    const dichte = this.modus === 'woche' ? `
      <div class="erfassen-feld">
        <span class="erfassen-feld__label">Darstellung</span>
        ${renderSegmentSwitch({ id: 'Darstellung', options: DICHTEN, value: this.dichte, attr: DICHTE_ATTR })}
      </div>` : '';
    return `
      ${this.quelle === 'beispiel' ? this.beispielHtml() : this.kampagneHtml()}
      <div class="erfassen-feld">
        <span class="erfassen-feld__label">Ansicht</span>
        ${renderSegmentSwitch({ id: 'Ansicht', options: MODI, value: this.modus, attr: MODUS_ATTR })}
      </div>${dichte}
      <div class="erfassen-feld">
        <span class="erfassen-feld__label">Zeitraum</span>
        <div class="pv-zeitraum">
          <button type="button" class="cal-band__pfeil" data-pk-schritt="-1" aria-label="Zurück">${icon('chevron-left')}</button>
          <button type="button" class="cal-band__pfeil" data-pk-schritt="1" aria-label="Weiter">${icon('chevron-right')}</button>
          <span class="pv-zeitraum__titel" data-pk-zeitraum>${escapeHtml(zeitraumTitel(this.modus, this.anker))}</span>
        </div>
      </div>`;
  }

  beispielHtml() {
    return `
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Anzahl Videos</span>
          <input type="number" class="form-input" min="1" max="${ANZAHL_MAX}" step="1" value="${this.anzahl}" data-pk-anzahl>
        </label>`;
  }

  kampagneHtml() {
    return `
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Kampagne suchen</span>
          <input type="search" class="form-input" placeholder="Name der Kampagne" data-pk-suche>
        </label>
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Kampagne</span>
          <select class="form-input" data-pk-kampagne>${kampagneOptionenHtml({ kampagnen: this.kampagnen, kampagne: this.kampagne, leer: 'Keine Kampagne gefunden' })}</select>
        </label>
        <label class="erfassen-feld">
          <span class="erfassen-feld__label">Produktion</span>
          <select class="form-input" data-pk-produktion${this.daten ? '' : ' disabled'}>${this.produktionOptionen()}</select>
        </label>`;
  }

  produktionOptionen() {
    const liste = this.daten?.produktionen || [];
    return `<option value="">Alle Produktionen</option>${liste.map(p => `<option value="${escapeHtml(p.id)}"${p.id === this.produktionId ? ' selected' : ''}>${escapeHtml(p.name || 'Ohne Namen')}</option>`).join('')}`;
  }

  segmente() {
    return {
      [QUELLE_ATTR]: (quelle) => void this.wechsleQuelle(quelle),
      [MODUS_ATTR]: (modus) => {
        // Vom Monat in die Woche: die Woche des ersten Videos im Monat statt der Woche vom 1.
        const modell = this.kontext()?.modell;
        const erstes = modus === 'woche' && modell ? imZeitraum(modell, { modus: 'monat', anker: this.anker })[0] : null;
        if (erstes) this.anker = erstes.postingDatum;
        this.modus = modus;
        this.renderFelder();
        this.aktualisiere();
      },
      [DICHTE_ATTR]: (dichte) => {
        this.dichte = dichte;
        this.aktualisiere();
      }
    };
  }

  onEreignis(e) {
    const t = e.target;
    const schritt = e.type === 'click' && t.closest('[data-pk-schritt]');
    if (schritt) {
      this.anker = verschiebeAnker(this.anker, this.modus, Number(schritt.dataset.pkSchritt));
      this.aktualisiere();
    } else if (t.matches('[data-pk-anzahl]') && e.type === 'input') {
      const n = Math.round(Number(t.value));
      if (!(n >= 1)) return;
      this.anzahl = Math.min(n, ANZAHL_MAX);
      this.beispiel = kalenderBeispiel(this.anzahl);
      this.baue();
      this.vorschauBald();
    } else if (t.matches('[data-pk-suche]') && e.type === 'input') {
      clearTimeout(this._sucheTimer);
      this._sucheTimer = setTimeout(() => void this.suchen(t.value), SUCHE_MS);
    } else if (t.matches('[data-pk-kampagne]') && e.type === 'change') {
      void this.waehleKampagne(t.value);
    } else if (t.matches('[data-pk-produktion]') && e.type === 'change') {
      this.produktionId = t.value;
      this.modell = kalenderModellFuer(this.daten, this.produktionId);
      this.aktualisiere();
    }
  }

  // ---------- View-Model ----------

  kontext() {
    if (this.quelle === 'beispiel') return this.beispiel && { ...this.beispiel };
    if (!this.modell || !this.kampagne) return null;
    const produktion = (this.daten?.produktionen || []).find(p => p.id === this.produktionId);
    return {
      modell: this.modell,
      ...kalenderKopf({ kampagne: this.kampagne, produktion }),
      kunde: this.daten?.kunde || null,
      posterUrls: this.posterUrls
    };
  }

  baue() {
    const k = this.kontext();
    this.vm = k ? kalenderPdfVm(k.modell, { ...k, modus: this.modus, anker: this.anker, dichte: this.dichte }) : null;
  }

  /** Neu bauen, Zeitraum im Feld nachziehen, Vorschau, und in der Kartenwoche Poster nachladen. */
  aktualisiere() {
    this.baue();
    const titel = this.root()?.querySelector('[data-pk-zeitraum]');
    if (titel && this.aktiv()) titel.textContent = zeitraumTitel(this.modus, this.anker);
    this.vorschau();
    void this.ladePoster();
  }

  mitPostern() {
    return this.quelle === 'kampagne' && !!this.modell && mitPostern(this);
  }

  /** Signierte Poster der Woche, die noch fehlen. @returns {Promise<boolean>} ob neue dazukamen */
  async ladePoster() {
    if (!this.mitPostern()) return false;
    const fehlend = imZeitraum(this.modell, { modus: this.modus, anker: this.anker })
      .filter(e => e.datei && !this.posterUrls.has(e.id));
    if (!fehlend.length) return false;
    const posterId = ++this._posterId;
    const urls = await kalenderPosterLinks(fehlend).catch((e) => {
      console.warn('PDF-Vorlagen: Poster nicht abrufbar', e);
      return new Map();
    });
    if (posterId !== this._posterId || !urls.size) return false;
    urls.forEach((url, id) => this.posterUrls.set(id, url));
    this.baue();
    this.vorschau();
    return true;
  }

  // ---------- Daten ----------

  async wechsleQuelle(quelle) {
    if (quelle === this.quelle) return;
    this.quelle = quelle;
    if (quelle === 'beispiel') this.anker = BEISPIEL_ANKER;
    else if (this.modell) this.anker = startAnker(this.modell, this.modus);
    this.baue();
    this.renderFelder();
    this.vorschau();
    if (quelle === 'kampagne' && !this.kampagnen.length) await this.suchen('');
  }

  async suchen(text) {
    const sucheId = ++this._sucheId;
    try {
      const kampagnen = await sucheKalenderKampagnen(text);
      if (sucheId !== this._sucheId) return;
      this.kampagnen = kampagnen;
    } catch (e) {
      console.error('❌ PDF-Vorlagen: Kampagnen nicht lesbar', e);
      this.status(`Kampagnen konnten nicht geladen werden: ${e?.message || 'Unbekannt'}`, 'fehler');
      return;
    }
    const select = this.root()?.querySelector('[data-pk-kampagne]');
    if (select) select.innerHTML = kampagneOptionenHtml({ kampagnen: this.kampagnen, kampagne: this.kampagne, leer: 'Keine Kampagne gefunden' });
  }

  async waehleKampagne(kampagneId) {
    this.kampagne = [this.kampagne, ...this.kampagnen].find(k => k && k.id === kampagneId) || null;
    this.daten = null;
    this.modell = null;
    this.produktionId = '';
    this.posterUrls = new Map();
    this._posterId += 1;
    this.baue();
    this.renderFelder();
    this.vorschau();
    if (!this.kampagne) return;
    const ladeId = ++this._ladeId;
    this.status('Lade Kalender …');
    try {
      const daten = await ladeKalenderDaten(this.kampagne);
      if (ladeId !== this._ladeId) return;
      this.daten = daten;
      this.modell = kalenderModellFuer(daten, '');
      this.anker = startAnker(this.modell, this.modus);
      this.status('');
    } catch (e) {
      console.error('❌ PDF-Vorlagen: Kalender nicht lesbar', e);
      if (ladeId === this._ladeId) this.status(`Kalender konnte nicht geladen werden: ${e?.message || 'Unbekannt'}`, 'fehler');
      return;
    }
    this.renderFelder();
    this.aktualisiere();
  }

  // ---------- PDF ----------

  async pdf(onSchritt) {
    if (!this.vm) return this.quelle === 'kampagne' ? 'Erst eine Kampagne wählen.' : 'Keine Daten für die Vorschau.';
    if (this.mitPostern()) {
      // Signed URLs leben nur Minuten: für die Function frisch holen
      this.status('Lade Poster …');
      this.posterUrls = new Map();
      if (!(await this.ladePoster())) this.baue();
    }
    this.status('PDF wird angelegt …');
    await druckeKalenderPdf(this.vm, onSchritt);
  }

  stop() {
    this._ladeId += 1;
    this._sucheId += 1;
    this._posterId += 1;
    clearTimeout(this._sucheTimer);
  }
}
