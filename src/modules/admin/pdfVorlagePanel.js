// pdfVorlagePanel.js
// Grundlage der Panels in PDF-Vorlagen (PdfVorlagenPage.js): je Vorlage ein Panel mit Feldern,
// Daten und PDF-Auftrag. Die Seite ruft nur diese Schnittstelle auf und rendert die Vorschau aus
// `vm` und `renderOptionen()`. Ein Panel, das gerade nicht gewählt ist, schreibt weder Status
// noch Vorschau, auch wenn seine Ladevorgänge noch zurückkommen.

import { escapeHtml } from '../../core/format.js';

export class PdfVorlagePanel {
  /** @param {import('./PdfVorlagenPage.js').PdfVorlagenPage} host */
  constructor(host) {
    this.host = host;
    this.vm = null;
    this._gestartet = false;
  }

  /** Erste Wahl der Vorlage: Startdaten setzen (synchron, ohne Netz). */
  start() {
    if (this._gestartet) return;
    this._gestartet = true;
    this.beginne();
  }

  aktiv() {
    return this.host.panel === this;
  }

  root() {
    return this.host.root();
  }

  status(text, art = '') {
    if (this.aktiv()) this.host.status(text, art);
  }

  vorschau() {
    if (this.aktiv()) this.host.aktualisiereVorschau();
  }

  vorschauBald() {
    if (this.aktiv()) this.host.vorschauBald();
  }

  renderFelder() {
    if (this.aktiv()) this.host.renderFelder();
  }

  // ---------- Von den Panels überschrieben ----------

  get hinweis() { return ''; }
  beginne() {}
  standHtml() { return ''; }
  kopfHtml() { return ''; }
  felderHtml() { return ''; }
  /** @returns {Record<string, (wert: string) => void>} data-Attribut des Umschalters → Handler */
  segmente() { return {}; }
  renderOptionen() { return {}; }
  /** click, input und change innerhalb der Seite (außer „PDF erzeugen“). */
  onEreignis() {}
  /** @returns {Promise<string|void>} Hinweis, warum es kein PDF gibt; sonst nichts */
  async pdf() {}
  stop() {}
}

/** Treffer der Suche; die gewählte Kampagne bleibt wählbar, auch wenn sie nicht mehr trifft. */
export function kampagneOptionenHtml({ kampagnen, kampagne, leer }) {
  const label = (k) => [k.kampagnenname || 'Ohne Namen', k.marke?.markenname || k.unternehmen?.firmenname].filter(Boolean).join(' · ');
  const liste = kampagne && !kampagnen.some(k => k.id === kampagne.id) ? [kampagne, ...kampagnen] : kampagnen;
  return `<option value="">${liste.length ? 'Kampagne wählen' : leer}</option>${liste.map(k => `<option value="${escapeHtml(k.id)}"${k.id === kampagne?.id ? ' selected' : ''}>${escapeHtml(label(k))}</option>`).join('')}`;
}
