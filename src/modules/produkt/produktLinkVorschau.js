// Link-Feld im Drawer "Produkt hinzufügen": erkennt einen Shop-Link, zeigt sofort eine
// Mini-Preview (produkt-link-vorschau, ohne KI) und pausiert solange die Auswahl im Bestand.
// Ein Link, den der Bestand schon hat, wird als "Schon im Bestand" gezeigt und nur verknüpft.

import { authorizedFetch } from '../../core/auth/getAccessToken.js';
import { toAbsoluteUrl } from '../../core/form/ai/SiteExtractHandler.js';
import { normalisiereProduktUrl } from '../briefing/create/briefingProduktSync.js';
import { vorschauHtml } from './produktHinzufuegenRender.js';

const VORSCHAU_ENDPOINT = '/.netlify/functions/produkt-link-vorschau';
const LINK_PAUSE_MS = 400;

/** @returns {Promise<object|null>} { name, shop, preis, waehrung, bildUrl, bilderAnzahl } oder null */
export async function ladeLinkVorschau(url) {
  try {
    const res = await authorizedFetch(VORSCHAU_ENDPOINT, { method: 'POST', body: JSON.stringify({ url }) });
    const body = await res.json().catch(() => null);
    return res.ok && body?.ok ? body.vorschau : null;
  } catch (error) {
    console.warn('Link-Vorschau nicht geladen:', error);
    return null;
  }
}

function shopAus(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function leererLink() {
  return { url: null, shop: '', zustand: 'leer', vorschau: null, name: '', nameManuell: false, nameBearbeiten: false, dublette: null };
}

export function installLinkVorschau(proto) {
  proto.bindLink = function bindLink(panel) {
    this.link = leererLink();
    this.linkGen = 0;
    const feld = panel.querySelector('[data-link]');
    feld.addEventListener('input', () => {
      clearTimeout(this.linkTimer);
      this.linkTimer = setTimeout(() => this.pruefeLink(), LINK_PAUSE_MS);
    });
    feld.addEventListener('paste', () => {
      clearTimeout(this.linkTimer);
      setTimeout(() => this.pruefeLink(), 0);
    });

    const karte = panel.querySelector('[data-vorschau]');
    karte.addEventListener('click', (e) => {
      if (!e.target.closest('[data-name-aendern]')) return;
      this.link.nameBearbeiten = true;
      this.renderVorschau();
      const name = karte.querySelector('[data-vorschau-name]');
      name?.focus();
      name?.select();
    });
    karte.addEventListener('input', (e) => {
      if (!e.target.matches('[data-vorschau-name]')) return;
      this.link.name = e.target.value;
      this.link.nameManuell = true;
    });
  };

  proto.pruefeLink = async function pruefeLink() {
    const panel = this.panel();
    if (!panel || !this.link) return;
    const roh = panel.querySelector('[data-link]').value;
    const url = toAbsoluteUrl(roh);

    if (url === this.link.url) {
      this.aktualisiereDublette();
      return;
    }
    const gen = ++this.linkGen;
    if (!url) {
      this.link = leererLink();
      this.renderVorschau();
      this.pausiereBestand(false);
      return;
    }

    this.link = { ...leererLink(), url, shop: shopAus(url), zustand: 'laedt' };
    this.aktualisiereDublette();
    this.pausiereBestand(true);
    if (this.link.dublette) return;

    const vorschau = await ladeLinkVorschau(url);
    if (gen !== this.linkGen || !this.panel()) return;
    this.link.vorschau = vorschau;
    this.link.zustand = vorschau ? 'fertig' : 'leer';
    if (!this.link.nameManuell) this.link.name = vorschau?.name || '';
    this.renderVorschau();
  };

  proto.aktualisiereDublette = function aktualisiereDublette() {
    if (!this.link?.url) return;
    const schluessel = normalisiereProduktUrl(this.link.url);
    this.link.dublette = schluessel
      ? (this.bestand || []).find(p => normalisiereProduktUrl(p.url) === schluessel) || null
      : null;
    if (this.link.dublette) this.link.zustand = 'fertig';
    this.renderVorschau();
  };

  proto.renderVorschau = function renderVorschau() {
    const panel = this.panel();
    if (!panel) return;
    const karte = panel.querySelector('[data-vorschau]');
    karte.hidden = !this.link.url;
    karte.innerHTML = this.link.url ? vorschauHtml(this.link) : '';
    this.aktualisiereFooter();
  };

  proto.pausiereBestand = function pausiereBestand(an) {
    const panel = this.panel();
    if (!panel) return;
    const bestand = panel.querySelector('[data-bestand]');
    bestand.inert = an;
    bestand.classList.toggle('is-pausiert', an);
    panel.querySelector('[data-pausiert]').hidden = !an;
  };
}
