// strategieToolbarActions.js
// Konzept-Toolbar, geteilt in Ansicht (Filter, Spalten, Kategorien, Casting), Aktionen (Vorschlag | Konzept anlegen),
// Teilen und ⋯-Menü. Eingebettet im Produktionsflow stehen Ansicht und Aktionen in der Werkzeugleiste
// über der Tabelle, Teilen und das Menü oben rechts in der Topbar. Dort sind Spalten, Kategorien,
// Casting verknüpfen und Teilen Buttons, auf der eigenen Seite stehen sie im ⋯.

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem } from '../../core/components/ToolbarMenu.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { renderTeilenKnopf, renderTeilenMenuEintrag } from '../../core/components/shareTeilenKnopf.js';
import { icon } from '../../core/icons/IconSystem.js';

const SPALTEN_TITLE = 'Spaltenreihenfolge und Sichtbarkeit';

/** Eigene Werkzeugleiste und Topbar: das Gerüst setzt `imFlow`, die Liste hat dort alle drei Slots. */
const imFlow = (detail) => detail.imFlow === true || Boolean(detail.viewRoot && detail.menuRoot);

/** @param {import('./StrategieDetail.js').StrategieDetail} detail */
export function renderKonzeptViewTools(detail) {
  const filter = detail.tableFilter?.renderToggle() || '';
  if (!imFlow(detail) || !detail.canEdit) return filter;
  const verknuepft = !!detail.strategie?.creator_auswahl_id;
  return `${filter}
          ${renderSeitenButton({ id: 'btn-strategie-detail-column-visibility', icon: 'spalten', label: 'Spalten', title: SPALTEN_TITLE, attrs: { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } })}
          ${renderSeitenButton({ id: 'btn-manage-kategorien', icon: 'kategorien', label: 'Kategorien', title: 'Kategorien verwalten' })}
          ${renderSeitenButton({
    id: 'btn-strategie-casting-link',
    icon: 'verknuepfen',
    label: verknuepft ? 'Casting lösen' : 'Casting verknüpfen',
    title: verknuepft ? 'Casting-Verknüpfung lösen' : 'Casting verknüpfen'
  })}`;
}

/** @param {import('./StrategieDetail.js').StrategieDetail} detail */
export function renderKonzeptActions(detail) {
  if (!detail.canEdit && !detail.canCreate) return '';
  const primary = detail.canEdit
    ? renderSeitenButton({ id: 'btn-open-add-drawer', icon: 'hinzufuegen', label: 'Konzept anlegen', variant: 'main' })
    : '';
  return `
          <div id="videoidee-vorschlag-block"></div>
          ${primary}
    `;
}

function teilenZiel(detail) {
  return { entityType: 'strategie', entityId: detail.strategieId || '', entityName: detail.strategie?.name || '' };
}

/** Teilen als Ghost-Button der Topbar. Nur im Produktionsflow, sonst steht Teilen im ⋯. */
export function renderKonzeptSeitenAktionen(detail) {
  if (!detail.canEdit || !imFlow(detail)) return '';
  return renderTeilenKnopf({ ...teilenZiel(detail), id: 'btn-share-strategie' });
}

/** @param {import('./StrategieDetail.js').StrategieDetail} detail */
export function renderKonzeptMenu(detail) {
  // Im Produktionsflow bleibt nichts fürs ⋯ übrig, dort steht nur der Abschnitt „Produktion“ (Ausweichmenü).
  if (!detail.canEdit || imFlow(detail)) return '';
  const verknuepft = !!detail.strategie?.creator_auswahl_id;
  return renderToolbarMenu({
    toggleId: 'btn-strategie-toolbar-menu',
    toggleIcon: OVERFLOW_ICON,
    sektion: 'Konzepte',
    itemsHtml: `
              ${renderTeilenMenuEintrag({ ...teilenZiel(detail), id: 'btn-share-strategie', anker: '#btn-strategie-toolbar-menu' })}
              ${renderToolbarMenuItem({ id: 'btn-strategie-casting-link', title: verknuepft ? 'Casting-Verknüpfung lösen' : 'Casting verknüpfen', icon: icon('link'), label: verknuepft ? 'Casting lösen' : 'Casting verknüpfen' })}
              ${renderToolbarMenuItem({ id: 'btn-manage-kategorien', title: 'Kategorien verwalten', icon: icon('tag'), label: 'Kategorien' })}
              ${renderToolbarMenuItem({ id: 'btn-strategie-detail-column-visibility', title: SPALTEN_TITLE, icon: icon('adjustments-horizontal'), label: 'Tabelle anpassen' })}
            `
  });
}
