// produktionMenue.js
// Aktionen einer Produktion (Name, Produktionsbudget, Löschen) als Menü-Einträge.
// Auf der Produktionsseite hängen sie als Abschnitt „Produktion“ an das ⋯-Menü ganz rechts
// in der Topbar, in der Kampagnen-Übersicht stehen sie im Zeilenmenü. Die Klicks bedient
// kampagneProduktionEvents.js über data-action.

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem, renderToolbarMenuTitel } from '../../core/components/ToolbarMenu.js';
import { icon } from '../../core/icons/IconSystem.js';

export function darfProduktionPflegen() {
  if (typeof window.isInvestor === 'function' && window.isInvestor()) return false;
  if (typeof window.isKunde === 'function' && window.isKunde()) return false;
  if (typeof window.isInternal === 'function' && window.isInternal()) return true;
  if (typeof window.isAdmin === 'function' && window.isAdmin()) return true;
  return false;
}

export function produktionOhneKooperationen(produktion) {
  return produktion?.koopAnzahl === 0;
}

/** Löschen gibt es nur für Produktionen ohne Kooperationen und mit Recht aufs Briefing. */
export function kannProduktionLoeschen(produktion) {
  return (window.canCreate?.('briefing') ?? false) && produktionOhneKooperationen(produktion);
}

export function renderProduktionItems(produktion, { kannLoeschen }) {
  const id = produktion.id;
  const loeschen = kannLoeschen
    ? `<div class="action-separator"></div>${renderToolbarMenuItem({
      icon: icon('trash'),
      label: 'Löschen',
      danger: true,
      data: { action: 'produktion-loeschen', id, 'produktion-loeschen': id }
    })}`
    : '';
  return `
    ${renderToolbarMenuItem({ icon: icon('pencil-square'), label: 'Name bearbeiten', data: { action: 'produktion-name', id } })}
    ${renderToolbarMenuItem({ icon: icon('currency-euro'), label: 'Produktionsbudget anpassen', data: { action: 'produktion-budget', id } })}
    ${loeschen}`;
}

/** Abschnitt „Produktion“ für die Menüs der Tabs. Leer ohne Produktion oder ohne Recht. */
export function renderProduktionAbschnitt(produktion) {
  if (!produktion?.id || !darfProduktionPflegen()) return '';
  return `${renderToolbarMenuTitel('Produktion')}${renderProduktionItems(produktion, { kannLoeschen: kannProduktionLoeschen(produktion) })}`;
}

/**
 * ⋯-Menü nur mit dem Produktions-Abschnitt für Tabs ohne eigenes Menü. Das CSS blendet es aus,
 * sobald der Tab ein eigenes ⋯-Menü hat (components.css), das den Abschnitt selbst mitbringt.
 * Setzt voraus, dass setToolbarMenuSeitenAbschnitt den Abschnitt schon kennt.
 */
export function renderProduktionMenuFallback(produktion) {
  if (!renderProduktionAbschnitt(produktion)) return '';
  return renderToolbarMenu({
    toggleIcon: OVERFLOW_ICON,
    toggleTitle: 'Produktion',
    sektion: 'Produktion',
    className: 'toolbar-menu--produktion'
  });
}
