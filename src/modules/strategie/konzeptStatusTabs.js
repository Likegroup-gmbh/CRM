// konzeptStatusTabs.js
// Reiter unter der Konzept-Tabelle (Entwurf O4): Offen · Prio 1 · Prio 2 · Alle · Freigegeben · Nicht umsetzen.
// Offen ist der Standard. Wer im Reiter Offen entscheidet, sieht die Zeile bis zum
// nächsten Reiterwechsel weiter (detail._entschiedenBehalten), sonst springt die Tabelle.
// „Nicht umsetzen“ steht in Alle als eigene rote Gruppe am Ende.
// Prio 1 und Prio 2 lesen die Prio-Spalte, alle anderen Reiter die Entscheidung.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { icon } from '../../core/icons/IconSystem.js';
import { ENTSCHEIDUNG, entscheidungVon } from './konzeptEntscheidung.js';
import { getStrategiePrio } from './strategiePrioOptions.js';

const PRIO_TABS = new Set(['prio_1', 'prio_2']);

export const KONZEPT_STATUS_TABS = Object.freeze([
  { id: 'offen', label: 'Offen' },
  { id: 'prio_1', label: 'Prio 1' },
  { id: 'prio_2', label: 'Prio 2' },
  { id: 'alle', label: 'Alle' },
  { id: 'freigegeben', label: 'Freigegeben' },
  { id: 'nicht_umsetzen', label: 'Nicht umsetzen' }
]);

export const STANDARD_STATUS_TAB = 'offen';

export function aktiverStatusTab(detail) {
  const tab = detail?._konzeptStatusTab;
  return KONZEPT_STATUS_TABS.some((t) => t.id === tab) ? tab : STANDARD_STATUS_TAB;
}

export function imStatusTab(item, tab) {
  if (tab === 'alle') return true;
  if (PRIO_TABS.has(tab)) return getStrategiePrio(item) === tab;
  return entscheidungVon(item) === tab;
}

/** Konzepte des aktiven Reiters. Vorschläge laufen getrennt und stehen nur in Offen und Alle. */
export function filterNachStatusTab(detail, items) {
  const tab = aktiverStatusTab(detail);
  const behalten = tab === 'offen' ? detail._entschiedenBehalten : null;
  return items.filter((item) => imStatusTab(item, tab) || behalten?.has(item.id));
}

export function zeigtVorschlaege(detail) {
  const tab = aktiverStatusTab(detail);
  return tab === 'offen' || tab === 'alle';
}

/** Nicht umsetzen ans Ende, außer im Reiter Offen (dort nur die gerade entschiedenen). */
export function trenneAbgelehnte(items) {
  const aktiv = [];
  const abgelehnt = [];
  items.forEach((item) => (entscheidungVon(item) === ENTSCHEIDUNG.NICHT_UMSETZEN ? abgelehnt : aktiv).push(item));
  return { aktiv, abgelehnt };
}

export function renderKonzeptStatusTabs(detail, items) {
  const aktiv = aktiverStatusTab(detail);
  const buttons = KONZEPT_STATUS_TABS.map((tab) => {
    const anzahl = items.filter((item) => imStatusTab(item, tab.id)).length;
    return `<button type="button" class="tab-button${tab.id === aktiv ? ' active' : ''}" data-konzept-status-tab="${tab.id}">
        ${tab.label}<span class="tab-count">${anzahl}</span>
      </button>`;
  }).join('');
  return `<div class="tab-navigation tab-navigation--liste monatsblatt-tabs kampagne-filter-tabs konzept-status-tabs">${buttons}</div>`;
}

export function setzeStatusTab(detail, tab) {
  if (!KONZEPT_STATUS_TABS.some((t) => t.id === tab)) return;
  detail._konzeptStatusTab = tab;
  detail._entschiedenBehalten = new Set();
  detail.leereAuswahl?.();
  detail.rerenderItemsTable();
}

/**
 * Rechts in der Kategorie-Zeile: „N von M freigegeben“ und „Alle offenen freigeben“.
 * @param {Array} items Konzepte der Gruppe im aktuellen Reiter
 * @param {boolean} darfEntscheiden
 */
export function renderKategorieFortschritt(kategorie, items, darfEntscheiden) {
  if (!items.length) return '';
  const freigegeben = items.filter((item) => entscheidungVon(item) === ENTSCHEIDUNG.FREIGEGEBEN).length;
  const offen = items.filter((item) => entscheidungVon(item) === ENTSCHEIDUNG.OFFEN).length;
  const knopf = darfEntscheiden && offen > 0
    ? `<button type="button" class="konzept-ghost-btn konzept-alle-freigeben" data-kategorie="${escapeAttr(kategorie)}">
        ${icon('check-circle')}<span>Alle offenen freigeben</span>
      </button>`
    : '';
  return `<span class="category-fortschritt">${freigegeben} von ${items.length} freigegeben</span>${knopf}`;
}
