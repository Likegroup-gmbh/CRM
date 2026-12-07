// briefingWerkzeuge.js
// Werkzeuge des eingebetteten Briefings (Produktion, Tab Briefing) in den Zonen der Seite:
// Umschalter Komprimiert | Alle Felder links in der Werkzeugleiste, Speicherstatus und Bearbeiten
// rechts vor „Briefing anlegen“, Teilen (Link kopieren, Per E-Mail senden) und das ⋯ mit
// Duplizieren und Löschen oben rechts in der Topbar. Auf /briefing/:id bleibt die Leiste im Dokument.

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem, renderToolbarMenuTitel } from '../../core/components/ToolbarMenu.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { ViewModeToggle } from '../../core/components/ViewModeToggle.js';
import { icon } from '../../core/icons/IconSystem.js';

function renderAnsicht(compact) {
  return ViewModeToggle.render([
    { buttonId: 'btn-briefing-ansicht-kompakt', label: 'Komprimiert', title: 'Nur ausgefüllte Felder', active: compact, attrs: 'type="button"' },
    { buttonId: 'btn-briefing-ansicht-alle', label: 'Alle Felder', title: 'Alle Felder anzeigen', active: !compact, attrs: 'type="button"' }
  ]);
}

function renderTeilen(canAnschreiben) {
  const items = `
    ${renderToolbarMenuTitel('Briefing teilen')}
    ${renderToolbarMenuItem({ id: 'btn-briefing-link-kopieren', icon: icon('link'), label: 'Link kopieren' })}
    ${canAnschreiben ? renderToolbarMenuItem({ id: 'btn-anschreiben-briefing', icon: icon('email-senden'), label: 'Per E-Mail senden', title: 'Briefing per E-Mail senden' }) : ''}`;
  return renderToolbarMenu({
    toggleTitle: 'Briefing teilen',
    toggleIcon: `${icon('teilen')}<span>Teilen</span>`,
    toggleClass: 'mdc-btn mdc-btn--ghost',
    className: 'toolbar-menu--teilen',
    itemsHtml: items
  });
}

function renderMenu({ canDuplicate, canDelete }) {
  const items = [
    canDuplicate ? renderToolbarMenuItem({
      id: 'btn-duplicate-briefing',
      icon: icon('document-duplicate'),
      label: 'Duplizieren',
      title: 'Briefing als neue Linie in dieser Produktion duplizieren'
    }) : '',
    canDelete ? renderToolbarMenuItem({ id: 'btn-delete-briefing', icon: icon('trash'), label: 'Briefing löschen', danger: true }) : ''
  ].join('');
  // Ohne eigene Einträge greift das ⋯ nur mit „Produktion“ (renderProduktionMenuFallback)
  return items.trim()
    ? renderToolbarMenu({ toggleId: 'btn-briefing-toolbar-menu', toggleIcon: OVERFLOW_ICON, sektion: 'Briefing', itemsHtml: items })
    : '';
}

/**
 * HTML je Slot. Teilen nur für Interne, „Per E-Mail senden“ nur für finale Briefings (canAnschreiben).
 * @returns {{ ansicht: string, werkzeuge: string, teilen: string, menu: string }}
 */
export function renderBriefingWerkzeuge({ compact = true, canEdit = false, canDelete = false, canAnschreiben = false, canDuplicate = false, canTeilen = false } = {}) {
  const status = canEdit ? '<span class="briefing-doc__status" data-briefing-status hidden>Gespeichert</span>' : '';
  const bearbeiten = canEdit
    ? renderSeitenButton({ id: 'btn-edit-briefing', icon: 'bearbeiten', label: 'Bearbeiten', title: 'Briefing im Formular bearbeiten' })
    : '';
  return {
    ansicht: renderAnsicht(compact),
    werkzeuge: `${status}${bearbeiten}`,
    teilen: canTeilen ? renderTeilen(canAnschreiben) : '',
    menu: renderMenu({ canDuplicate, canDelete })
  };
}

/** @param {{ ansicht?: Element|null, werkzeuge?: Element|null, teilen?: Element|null, menu?: Element|null }} slots */
export function fuelleBriefingWerkzeuge(slots, html) {
  for (const [name, el] of Object.entries(slots || {})) {
    if (el) el.innerHTML = html[name] || '';
  }
}

export function leereBriefingWerkzeuge(slots) {
  fuelleBriefingWerkzeuge(slots, {});
}
