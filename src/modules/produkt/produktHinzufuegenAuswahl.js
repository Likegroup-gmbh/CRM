// Mehrfachauswahl im Produktbestand des Drawers "Produkt hinzufügen": Checkbox je Zeile,
// gewählte Produkte als Chips im Suchfeld, Kopf-Checkbox wählt alle sichtbaren Treffer.
// Gefiltert wird im Browser, der Bestand eines Unternehmens ist klein genug.

import { ProduktService } from './ProduktService.js';
import { normalizeProduktName } from '../briefing/create/briefingProduktSync.js';
import { bestandZeileHtml, bestandLeerHtml, chipHtml } from './produktHinzufuegenRender.js';

const BESTAND_LIMIT = 500;

function produkteText(n) {
  return n === 1 ? '1 Produkt' : `${n} Produkte`;
}

export function installAuswahl(proto) {
  proto.ladeBestand = async function ladeBestand() {
    try {
      this.bestand = await ProduktService.searchByName(this.unternehmenId, '', {
        excludeIds: this.verknuepftIds,
        limit: BESTAND_LIMIT
      });
    } catch (error) {
      console.error('Produktbestand nicht geladen:', error);
      this.bestand = [];
      this.bestandFehler = true;
    }
    if (!this.panel()) return;
    const bezug = this.panel().querySelector('[data-bestand-bezug]');
    bezug.textContent = [this.unternehmenName, produkteText(this.bestand.length)].filter(Boolean).join(' · ');
    this.renderBestand();
    this.pruefeLink?.();
  };

  proto.sichtbareProdukte = function sichtbareProdukte() {
    const term = normalizeProduktName(this.suchbegriff || '');
    if (!term) return this.bestand;
    return this.bestand.filter(p => normalizeProduktName(`${p.name} ${p.kurzbeschreibung || ''}`).includes(term));
  };

  proto.renderBestand = function renderBestand() {
    const panel = this.panel();
    if (!panel) return;
    const liste = panel.querySelector('[data-liste]');
    const sichtbar = this.sichtbareProdukte();

    if (this.bestandFehler) liste.innerHTML = bestandLeerHtml('Produktbestand konnte nicht geladen werden.');
    else if (!sichtbar.length) liste.innerHTML = bestandLeerHtml(this.suchbegriff ? 'Kein Treffer.' : 'Noch kein weiteres Produkt im Bestand.');
    else liste.innerHTML = sichtbar.map(p => bestandZeileHtml(p, this.auswahl.has(p.id))).join('');
    this.aktualisiereAuswahl();
  };

  /** Zähler, Chips, Checkboxen und Footer nachziehen, ohne die Liste neu zu bauen (Fokus bleibt). */
  proto.aktualisiereAuswahl = function aktualisiereAuswahl() {
    const panel = this.panel();
    if (!panel) return;
    const sichtbar = this.sichtbareProdukte();
    panel.querySelectorAll('[data-liste] input[data-produkt-id]').forEach((box) => {
      box.checked = this.auswahl.has(box.dataset.produktId);
      box.closest('tr')?.classList.toggle('is-gewaehlt', box.checked);
    });

    const meta = panel.querySelector('[data-meta]');
    meta.hidden = !sichtbar.length;
    panel.querySelector('[data-zaehler]').textContent = this.auswahl.size
      ? `${this.auswahl.size} von ${this.bestand.length} ausgewählt`
      : produkteText(sichtbar.length);
    const gewaehlt = sichtbar.filter(p => this.auswahl.has(p.id)).length;
    const alle = panel.querySelector('[data-alle]');
    alle.disabled = !sichtbar.length;
    alle.checked = gewaehlt > 0 && gewaehlt === sichtbar.length;
    alle.indeterminate = gewaehlt > 0 && gewaehlt < sichtbar.length;

    this.renderChips();
    this.aktualisiereFooter();
  };

  proto.renderChips = function renderChips() {
    const chips = this.panel()?.querySelector('[data-chips]');
    if (!chips) return;
    chips.innerHTML = this.bestand.filter(p => this.auswahl.has(p.id)).map(chipHtml).join('');
  };

  proto.setzeAuswahl = function setzeAuswahl(ids, an) {
    for (const id of ids) {
      if (an) this.auswahl.add(id);
      else this.auswahl.delete(id);
    }
    this.aktualisiereAuswahl();
  };

  proto.bindAuswahl = function bindAuswahl(panel) {
    const suche = panel.querySelector('[data-suche]');
    const leeren = panel.querySelector('[data-suche-leeren]');
    const filtern = () => {
      this.suchbegriff = suche.value;
      leeren.hidden = !suche.value;
      this.renderBestand();
    };
    suche.addEventListener('input', filtern);
    leeren.addEventListener('click', () => {
      suche.value = '';
      filtern();
      suche.focus();
    });
    suche.addEventListener('keydown', (e) => {
      if (e.key !== 'Backspace' || suche.value || !this.auswahl.size) return;
      const letzte = [...this.auswahl].pop();
      this.setzeAuswahl([letzte], false);
    });

    const liste = panel.querySelector('[data-liste]');
    liste.addEventListener('change', (e) => {
      const box = e.target.closest('input[data-produkt-id]');
      if (box) this.setzeAuswahl([box.dataset.produktId], box.checked);
    });
    liste.addEventListener('click', (e) => {
      if (e.target.closest('input')) return;
      const box = e.target.closest('tr')?.querySelector('input[data-produkt-id]');
      if (box) this.setzeAuswahl([box.dataset.produktId], !box.checked);
    });

    panel.querySelector('[data-chips]').addEventListener('click', (e) => {
      const entfernen = e.target.closest('[data-chip-entfernen]');
      if (!entfernen) return;
      this.setzeAuswahl([entfernen.dataset.chipEntfernen], false);
      suche.focus();
    });

    panel.querySelector('[data-alle]').addEventListener('change', (e) => {
      const ids = this.sichtbareProdukte().map(p => p.id);
      this.setzeAuswahl(ids, e.currentTarget.checked);
    });
  };
}
