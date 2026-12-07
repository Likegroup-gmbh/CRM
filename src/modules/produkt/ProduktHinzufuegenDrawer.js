// Drawer "Produkt hinzufügen" aus der Kooperationstabelle: ein neues Produkt per Link anlegen
// oder mehrere aus dem Produktbestand des Unternehmens wählen. Neu angelegt gilt die
// Dubletten-Regel aus dem Briefing (ADR 0074). Das Produkt hängt sofort an der Kooperation und
// an ihrer Linie; der Scraper füllt danach auf dem Server die leeren Felder und Bilder (ADR 0092).

import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { addBriefingProdukte } from '../briefing/BriefingProdukte.js';
import { syncEintrag } from '../briefing/create/briefingProduktSync.js';
import { produktVerknuepfen } from '../kampagne/kooperationProdukte.js';
import { DRAWER_ID, geruestHtml } from './produktHinzufuegenRender.js';
import { installAuswahl } from './produktHinzufuegenAuswahl.js';
import { installLinkVorschau } from './produktLinkVorschau.js';
import { liesProduktAufServerAus } from './produktAuslesenServer.js';

/**
 * @param {{ kooperationId: string, unternehmenId: string, unternehmenName?: string, markeId?: string|null,
 *           briefingId?: string|null, verknuepftIds?: string[],
 *           onDone?: (links: object[]) => void,
 *           onBefuellt?: (link: object, ergebnis: { produkt: object|null }|null, error?: Error) => void }} opts
 */
export function openProduktHinzufuegenDrawer(opts) {
  return new ProduktHinzufuegenDrawer(opts).open();
}

export class ProduktHinzufuegenDrawer {
  constructor({ kooperationId, unternehmenId, unternehmenName = '', markeId = null, briefingId = null, verknuepftIds = [], onDone = null, onBefuellt = null }) {
    this.kooperationId = kooperationId;
    this.unternehmenId = unternehmenId;
    this.unternehmenName = unternehmenName;
    this.markeId = markeId;
    this.briefingId = briefingId;
    this.verknuepftIds = verknuepftIds;
    this.onDone = onDone;
    this.onBefuellt = onBefuellt;
    this.bestand = [];
    this.auswahl = new Set();
    this.suchbegriff = '';
    this.busy = false;
  }

  panel() {
    return document.getElementById(DRAWER_ID);
  }

  open() {
    if (!this.unternehmenId) {
      window.toastSystem?.show('Kein Unternehmen an der Kampagne – Produkt kann nicht angelegt werden', 'error');
      return;
    }
    this.removeDrawer();
    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${DRAWER_ID}-overlay`;
    const panel = document.createElement('div');
    panel.id = DRAWER_ID;
    panel.className = 'drawer-panel drawer-panel--tabelle produkt-hinzufuegen-drawer';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `${DRAWER_ID}-titel`);
    panel.innerHTML = geruestHtml({ unternehmenName: this.unternehmenName });
    overlay.addEventListener('click', () => this.close());
    document.body.append(overlay, panel);
    this.bind(panel);
    requestAnimationFrame(() => {
      panel.classList.add('show');
      panel.querySelector('[data-link]')?.focus();
    });
    void this.ladeBestand();
  }

  bind(panel) {
    panel.querySelector('.drawer-close-btn').addEventListener('click', () => this.close());
    panel.querySelector('[data-action="close"]').addEventListener('click', () => this.close());
    panel.querySelector('[data-action="hinzufuegen"]').addEventListener('click', () => this.hinzufuegen());
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.close();
    });
    this.bindLink(panel);
    this.bindAuswahl(panel);
  }

  /** Status links und Beschriftung des Hauptbuttons aus Link und Auswahl. */
  aktualisiereFooter() {
    const panel = this.panel();
    if (!panel || !this.link) return;
    const n = this.auswahl.size;
    let status = 'Nichts ausgewählt';
    let label = 'Hinzufügen';
    let bereit = n > 0;
    if (this.link.url) {
      status = this.link.dublette ? 'Schon im Bestand' : 'Neues Produkt erkannt';
      label = this.link.dublette ? 'Hinzufügen' : 'Anlegen & hinzufügen';
      bereit = true;
    } else if (n) {
      status = `${n} ausgewählt`;
      label = n === 1 ? 'Hinzufügen' : `${n} Produkte hinzufügen`;
    }
    panel.querySelector('[data-status]').textContent = status;
    panel.querySelector('[data-aktion-label]').textContent = label;
    panel.querySelector('[data-action="hinzufuegen"]').disabled = this.busy || !bereit;
  }

  setzeBusy(an) {
    this.busy = an;
    this.aktualisiereFooter();
  }

  async verknuepfe(produktId) {
    const link = await produktVerknuepfen(this.kooperationId, produktId);
    if (this.briefingId) {
      try {
        await addBriefingProdukte(this.briefingId, [produktId]);
      } catch (error) {
        console.warn('Produkt nicht an die Linie gehängt:', error);
      }
    }
    return link;
  }

  hinzufuegen() {
    if (this.busy) return;
    return this.link?.url ? this.perLinkAnlegen() : this.auswahlHinzufuegen();
  }

  async auswahlHinzufuegen() {
    const ids = [...this.auswahl];
    if (!ids.length) return;
    this.setzeBusy(true);
    try {
      const links = [];
      for (const id of ids) links.push(await this.verknuepfe(id));
      window.toastSystem?.show(links.length === 1 ? 'Produkt hinzugefügt' : `${links.length} Produkte hinzugefügt`, 'success');
      this.close();
      this.onDone?.(links);
    } catch (error) {
      console.error('Produkte nicht verknüpft:', error);
      window.toastSystem?.show(error.message || 'Produkte konnten nicht hinzugefügt werden', 'error');
      this.setzeBusy(false);
    }
  }

  async perLinkAnlegen() {
    const { url, name, dublette } = this.link;
    this.setzeBusy(true);
    try {
      const ergebnis = dublette
        ? { id: dublette.id, art: 'verknuepft', urlNeu: false }
        : await syncEintrag({ name: name.trim(), url }, { unternehmenId: this.unternehmenId, markeId: this.markeId });
      if (!ergebnis) throw new Error('Produkt konnte nicht angelegt werden');
      const link = await this.verknuepfe(ergebnis.id);
      const befuellen = ergebnis.art === 'angelegt' || ergebnis.urlNeu;
      if (befuellen) link._befuellung = 'laeuft';
      window.toastSystem?.show(ergebnis.art === 'angelegt' ? 'Produkt angelegt – Daten werden im Hintergrund ergänzt' : 'Vorhandenes Produkt verknüpft', 'success');
      this.close();
      this.onDone?.([link]);
      if (befuellen) this.befuelleImHintergrund(link, url);
    } catch (error) {
      console.error('Produkt nicht angelegt:', error);
      window.toastSystem?.show(error.message || 'Produkt konnte nicht angelegt werden', 'error');
      this.setzeBusy(false);
    }
  }

  befuelleImHintergrund(link, url) {
    liesProduktAufServerAus(link.produkt_id, url)
      .then((ergebnis) => this.onBefuellt?.(link, ergebnis))
      .catch((error) => {
        console.warn('Produktseite nicht ausgelesen:', error);
        this.onBefuellt?.(link, null, error);
      });
  }

  close() {
    const panel = this.panel();
    if (!panel) return;
    clearTimeout(this.linkTimer);
    panel.classList.remove('show');
    // Gezielt diese Elemente entfernen: ein gleich wieder geöffneter Drawer trägt dieselbe ID
    const overlay = document.getElementById(`${DRAWER_ID}-overlay`);
    panel.id = `${DRAWER_ID}-schliesst`;
    if (overlay) overlay.id = '';
    setTimeout(() => {
      overlay?.remove();
      panel.remove();
    }, DRAWER_EXIT_MS);
  }

  removeDrawer() {
    document.getElementById(`${DRAWER_ID}-overlay`)?.remove();
    document.getElementById(DRAWER_ID)?.remove();
  }
}

installAuswahl(ProduktHinzufuegenDrawer.prototype);
installLinkVorschau(ProduktHinzufuegenDrawer.prototype);
