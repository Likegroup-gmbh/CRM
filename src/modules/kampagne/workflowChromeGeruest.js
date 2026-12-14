// workflowChromeGeruest.js
// Gerüst der Tab-Werkzeuge im Produktionsflow für Produkte, Personas, Casting und Konzepte:
// Suche/Filter (links) und Aktionen (rechts) in der Werkzeugleiste über dem Inhalt,
// das ⋯-Menü des Tabs oben rechts in der Topbar.
// Diese Tabs rendern ihre Werkzeuge erst nach dem Laden. Das Gerüst steht vorher
// schon da, mit derselben Optik und nur aus Rechten gebaut, ohne IDs und inert.
// Beim Tab-Wechsel blendet das CSS es sofort ein, das Mounten ersetzt es live.

import { SearchInput } from '../../core/components/SearchInput.js';
import { columnStartsCollapsed, renderFilterTools } from '../../core/filterColumn/filterColumnView.js';
import { renderSortToolGeruest } from '../../core/filterColumn/sortTool.js';
import { renderCastingActions, renderCastingMenu, renderCastingSeitenAktionen, renderCastingViewTools } from '../creator-auswahl/castingTableRender.js';
import { addLeisteOffen } from '../creator-auswahl/castingAddLeiste.js';
import { renderKonzeptActions, renderKonzeptMenu, renderKonzeptSeitenAktionen, renderKonzeptViewTools } from '../strategie/strategieToolbarActions.js';
import { ohneLinieHinweis, renderProduktEinladenSeitenButton } from '../einladung/kundeEinladen.js';
import { produktListAktionen } from '../produkt/produktListAktionen.js';
import { personaListAktionen } from '../persona/personaListAktionen.js';
import { effectiveLinie } from './linienScope.js';

/** Slots der Werkzeugleiste (rechts), in die Worksheets und Listen ihre Aktionen rendern. */
export const TAB_TOOLS_ID = {
  briefing: 'kampagne-briefing-tools',
  casting: 'kampagne-casting-tools',
  konzepte: 'kampagne-konzept-tools',
  produkte: 'kampagne-produkte-tools',
  personas: 'kampagne-personas-tools'
};

/** Slots der Werkzeugleiste (links), in die Worksheets und Listen Suche und Filter rendern. */
export const TAB_VIEW_ID = {
  casting: 'kampagne-casting-view',
  konzepte: 'kampagne-konzept-view',
  produkte: 'kampagne-produkte-view',
  personas: 'kampagne-personas-view',
  skripte: 'kampagne-skripte-view',
  vertraege: 'kampagne-vertraege-view',
  rechnungen: 'kampagne-rechnungen-view'
};

/** Slots der Topbar für das ⋯-Menü des Tabs. */
export const TAB_MENU_ID = {
  briefing: 'kampagne-briefing-menu',
  casting: 'kampagne-casting-menu',
  konzepte: 'kampagne-konzept-menu',
  produkte: 'kampagne-produkte-menu'
};

/** Slot der Topbar für das Teilen-Popover, links von Kunde einladen. Briefing füllt Werkzeuge, ⋯ und Teilen ohne Gerüst. */
export const TAB_TEILEN_ID = {
  briefing: 'kampagne-briefing-teilen'
};

const GERUEST_CLASS = 'kampagne-tab-geruest';

// Muss zu den Schlüsseln der *FilterSpalte.js-Module passen.
const FILTER_KEY = {
  casting: 'casting', konzepte: 'konzept', produkte: 'produkt', personas: 'persona', skripte: 'skripte', vertraege: 'vertraege'
};

// Tabs, deren View-Slot nur den Button der Filterspalte trägt (workflowPaneFilter.js)
const NUR_FILTER_TABS = new Set(['skripte', 'vertraege']);

const KATALOG = {
  produkte: { entity: 'produkt', placeholder: 'Produkt suchen...' },
  personas: { entity: 'persona', placeholder: 'Persona suchen...' }
};

const LEER = { chrome: '', view: '', menu: '' };

/**
 * Markup als Gerüst: inert (kein Klick, kein Fokus) und ohne IDs, damit nichts mit
 * den Live-Elementen kollidiert und keine Handler an tote Buttons gehen.
 */
export function geruestHtml(html) {
  const inhalt = String(html || '').replace(/\sid="[^"]*"/g, '').trim();
  return inhalt ? `<div class="${GERUEST_CLASS}" inert>${inhalt}</div>` : '';
}

/** Live-Inhalt eines Slots einfrieren: bleibt sichtbar, bis das nächste Mounten ihn ersetzt. */
export function einfrieren(slot) {
  if (!slot?.firstElementChild) return;
  if (slot.children.length === 1 && slot.firstElementChild.classList.contains(GERUEST_CLASS)) return;
  slot.innerHTML = geruestHtml(slot.innerHTML);
}

function katalogCanEdit(entity) {
  return Boolean(window.isAdmin?.() || window.currentUser?.permissions?.[entity]?.can_edit);
}

function katalogGeruest(tab, detail) {
  const { entity, placeholder } = KATALOG[tab];
  const canEdit = katalogCanEdit(entity);
  const linie = effectiveLinie(detail, 'produkte');
  const unternehmenId = detail?.kampagneData?.unternehmen_id;
  const chrome = tab === 'produkte'
    ? produktListAktionen({ canEdit, kannUebernehmen: Boolean(linie && unternehmenId) })
    : personaListAktionen({ canEdit });
  // Kunde einladen (Secondary) in der Topbar, wie es die Liste nach dem Laden setzt (produktEinreichungen.js)
  const menu = tab === 'produkte' && canEdit && unternehmenId
    ? renderProduktEinladenSeitenButton(linie ? '' : ohneLinieHinweis())
    : '';
  const view = `${SearchInput.render(entity, { placeholder })}${filterToggle(tab)}`;
  return { chrome, view, menu };
}

// Wie die Live-Werkzeuge: Sortierung | Filter (alle Tabs mit Filterspalte haben mehrere Sortierungen)
function filterToggle(tab) {
  const key = FILTER_KEY[tab];
  return renderFilterTools({
    key,
    collapsed: columnStartsCollapsed(`${key}-filter-column-collapsed`, { defaultCollapsed: true }),
    sortHtml: renderSortToolGeruest()
  });
}

function castingGeruest(detail) {
  // Ohne Casting-Liste rendert der Tab einen leeren Zustand ohne Werkzeuge
  if (detail?.sourcingListenCount === 0) return LEER;
  const ctx = {
    canCreate: window.permissionSystem?.can('sourcing', 'create') ?? false,
    canEdit: window.permissionSystem?.can('sourcing', 'edit') ?? false,
    imFlow: true,
    addLeisteOffen: addLeisteOffen()
  };
  return {
    chrome: renderCastingActions(ctx),
    view: renderCastingViewTools({ ...ctx, filterToggleHtml: filterToggle('casting') }),
    menu: renderCastingSeitenAktionen(ctx) + renderCastingMenu(ctx)
  };
}

function konzeptGeruest(detail) {
  if (Array.isArray(detail?.strategien) && detail.strategien.length === 0) return LEER;
  const rechte = {
    canEdit: window.canEdit?.('strategie') ?? false,
    canCreate: window.canCreate?.('strategie') ?? false,
    imFlow: true
  };
  return {
    chrome: renderKonzeptActions(rechte),
    view: renderKonzeptViewTools({ ...rechte, tableFilter: { renderToggle: () => filterToggle('konzepte') } }),
    menu: renderKonzeptSeitenAktionen(rechte) + renderKonzeptMenu(rechte)
  };
}

/** Roh-Markup der drei Zonen eines Tabs. Tabs ohne Gerüst liefern leere Strings. */
export function renderTabGeruest(tab, detail) {
  if (KATALOG[tab]) return katalogGeruest(tab, detail);
  if (tab === 'casting') return castingGeruest(detail);
  if (tab === 'konzepte') return konzeptGeruest(detail);
  if (NUR_FILTER_TABS.has(tab)) return { ...LEER, view: filterToggle(tab) };
  return LEER;
}

export function renderChromeGeruest(tab, detail) {
  return geruestHtml(renderTabGeruest(tab, detail).chrome);
}

export function renderViewGeruest(tab, detail) {
  return geruestHtml(renderTabGeruest(tab, detail).view);
}

export function renderMenuGeruest(tab, detail) {
  return geruestHtml(renderTabGeruest(tab, detail).menu);
}

function slots(tab) {
  return [TAB_TOOLS_ID[tab], TAB_VIEW_ID[tab], TAB_MENU_ID[tab]].map(id => (id && document.getElementById(id)) || null);
}

/** Alle Slots des Tabs zurück aufs Gerüst (Tab verlassen, Worksheet abgebaut). */
export function restoreTabGeruest(tab, detail) {
  if (!TAB_TOOLS_ID[tab]) return;
  const { chrome, view, menu } = renderTabGeruest(tab, detail);
  const [tools, viewSlot, menuSlot] = slots(tab);
  if (tools) tools.innerHTML = geruestHtml(chrome);
  if (viewSlot) viewSlot.innerHTML = geruestHtml(view);
  if (menuSlot) menuSlot.innerHTML = geruestHtml(menu);
}

/** Alle Slots leeren: der Tab zeigt keine Werkzeuge (leere Liste, Fehler, offene Ansicht). */
export function clearTabChrome(tab) {
  for (const slot of slots(tab)) {
    if (slot) slot.innerHTML = '';
  }
}
