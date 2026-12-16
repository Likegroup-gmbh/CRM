// castingToolbarRender.js
// Werkzeuge der Casting-Liste: Suche, Filter und Spalten (Ansicht), Vorschlag und Creator anschreiben
// (Aktionen), Teilen (Seitenaktion) und das ⋯-Menü. Im Produktionsflow (`ctx.imFlow`) stehen Spalten,
// Kategorien und Teilen als Buttons in Werkzeugleiste und Topbar, auf der eigenen Seite bleiben sie im ⋯.

import { SearchInput } from '../../core/components/SearchInput.js';
import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem } from '../../core/components/ToolbarMenu.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { renderTeilenKnopf, renderTeilenMenuEintrag } from '../../core/components/shareTeilenKnopf.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml } from '../../core/format.js';
import { getListenTkp, tkpAlsEingabe } from './castingPreisZellen.js';
import { renderCreatorHinzufuegenButton, zeigtAddLeisteButton } from './castingAddLeiste.js';

const SPALTEN_TITLE = 'Spaltenreihenfolge und Sichtbarkeit';
const KATEGORIEN_TITLE = 'Kategorien verwalten';

const KUNDEN_CALL_ICON = icon('phone');
const MANAGEMENT_ANFRAGE_ICON = icon('user-plus');

/** TKP der Liste, oben im Plus-Menü. Klicks hier schließen das Menü nicht. */
function renderTkpZeile(ctx) {
  return `
    <label class="action-submenu toolbar-tkp-zeile">
      <span class="toolbar-tkp-label">
        ${icon('currency-euro')}
        <span>TKP</span>
      </span>
      <span class="toolbar-tkp-eingabe">
        <input id="sourcing-listen-tkp" class="toolbar-tkp-feld" type="text" inputmode="decimal"
          autocomplete="off" spellcheck="false"
          value="${escapeHtml(tkpAlsEingabe(getListenTkp(ctx.liste)))}"
          title="Euro pro 1.000 Views"
          aria-label="TKP in Euro pro 1.000 Views">
        <span>€</span>
      </span>
    </label>`;
}

/** Ansichts-Steuerung: Suche, Filter, im Flow auch Spalten. Im Produktionsflow links in der Werkzeugleiste. */
export function renderCastingViewTools(ctx = {}) {
  const spalten = ctx.imFlow && ctx.canCreate
    ? `${renderSeitenButton({ id: 'btn-sourcing-tabelle-anpassen', icon: 'spalten', label: 'Spalten', title: SPALTEN_TITLE, attrs: { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } })}
        ${renderSeitenButton({ id: 'btn-sourcing-kategorien', icon: 'kategorien', label: 'Kategorien', title: KATEGORIEN_TITLE })}`
    : '';
  return `
        ${SearchInput.render('sourcing-item', {
          placeholder: 'Name suchen...',
          currentValue: ctx.searchQuery || ''
        })}
        ${ctx.filterToggleHtml || ''}
        ${spalten}
  `;
}

/**
 * Aktionen: Vorschlag, Creator anschreiben. Im Produktionsflow rechts in der Werkzeugleiste:
 * Creator anschreiben (Ghost), danach Creator hinzufügen (Main, deaktiviert bei offener Leiste).
 */
export function renderCastingActions(ctx = {}) {
  const anschreiben = ctx.canCreate
    ? renderSeitenButton({
      id: 'btn-creator-anfrage',
      icon: 'email-senden',
      label: 'Creator anschreiben',
      variant: ctx.imFlow ? 'ghost' : 'main',
      title: 'Alle Creator mit Mail anfragen, mit Management über das Management'
    })
    : '';
  const hinzufuegen = zeigtAddLeisteButton(ctx)
    ? renderCreatorHinzufuegenButton({ offen: ctx.addLeisteOffen !== false })
    : '';
  return `
        <div id="casting-vorschlag-block"></div>
        ${anschreiben}${hinzufuegen}
  `;
}

function teilenZiel(ctx) {
  return { entityType: 'sourcing', entityId: ctx.liste?.id || '', entityName: ctx.liste?.name || '' };
}

/** Teilen als Ghost-Button der Topbar. Nur im Produktionsflow, sonst steht Teilen im ⋯. */
export function renderCastingSeitenAktionen(ctx = {}) {
  if (!ctx.imFlow || !ctx.canCreate) return '';
  return renderTeilenKnopf({ ...teilenZiel(ctx), id: 'btn-share-sourcing' });
}

/** ⋯-Menü der Liste. Im Produktionsflow oben rechts in der Topbar, ohne Teilen und Spalten. */
export function renderCastingMenu(ctx = {}) {
  if (!ctx.canCreate) return '';
  const verknuepft = Boolean(ctx.liste?.strategie_id);
  const eigeneSeite = ctx.imFlow ? '' : `
            ${renderTeilenMenuEintrag({ ...teilenZiel(ctx), id: 'btn-share-sourcing', anker: '#btn-sourcing-toolbar-menu' })}`;
  const kategorien = ctx.imFlow ? '' : `
            ${renderToolbarMenuItem({ id: 'btn-sourcing-kategorien', title: KATEGORIEN_TITLE, icon: icon('tag'), label: 'Kategorien' })}`;
  const tabelle = ctx.imFlow ? '' : `
            ${renderToolbarMenuItem({ id: 'btn-sourcing-tabelle-anpassen', title: SPALTEN_TITLE, icon: icon('adjustments-horizontal'), label: 'Tabelle anpassen' })}`;
  return renderToolbarMenu({
    toggleId: 'btn-sourcing-toolbar-menu',
    toggleIcon: OVERFLOW_ICON,
    sektion: 'Casting',
    itemsHtml: `
            ${renderTkpZeile(ctx)}
            ${renderToolbarMenuItem({ id: 'btn-management-anfrage', title: 'Managements um Creator-Vorschläge bitten', icon: MANAGEMENT_ANFRAGE_ICON, label: 'Managements anfragen' })}
            ${renderToolbarMenuItem({ id: 'btn-sourcing-konzept-link', title: verknuepft ? 'Konzept-Verknüpfung lösen' : 'Konzept verknüpfen', icon: icon('link'), label: verknuepft ? 'Konzept lösen' : 'Konzept verknüpfen' })}
            ${kategorien}${eigeneSeite}
            ${renderToolbarMenuItem({ id: 'btn-kunden-call-toggle', title: 'EK und CPM für Kundenpräsentation ausblenden', icon: KUNDEN_CALL_ICON, label: 'Kunden Call', active: ctx.kundenCallActive || false })}${tabelle}
          `
  });
}
