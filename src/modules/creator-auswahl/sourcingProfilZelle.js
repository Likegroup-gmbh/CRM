// sourcingProfilZelle.js
// Link-Zelle der Casting-Tabelle fuer Instagram und TikTok. Das Geruest liegt zentral in
// src/core/components/chipCell.js; hier kommt der Inhalt dazu:
//
//   [Instagram-Profil]  [Abrufen]
//   [Stand-Zeile]
//
// Die Aktion sitzt direkt in der Zeile, es gibt keine schwebende Leiste. Die ueberlagerte
// vorher die Nachbarzeile, sodass TikTok unter Instagram nicht erreichbar war. "Instagram-Profil"
// bzw. "TikTok-Profil" ist selbst der Link und oeffnet das Profil im neuen Tab (Liste durchklicken);
// die Stand-Zeile zeigt, wie alt die Daten sind. Ein Klick daneben (Stand-Zeile, freie Flaeche)
// geht ins Eingabefeld, dort steht die URL zum Aendern.
// Was je Plattform anders ist (Felder, Texte), steht in sourcingProfilPlattformen.js.

import {
  applyChipCellState, findChipCell, renderChipCell, renderPlatformChip
} from '../../core/components/chipCell.js';
import { escapeHtml } from '../../core/format.js';
import { socialHref } from '../../core/format/socialLink.js';
import { icon } from '../../core/icons/IconSystem.js';
import {
  abrufZustand, formatStand, formatStandKurz, profilChipLabel, profilHandle, profilPlattform
} from './sourcingProfilPlattformen.js';

function buttonZustand(item, plattform) {
  const { name } = profilPlattform(plattform);
  const { zustand, fehler, stand } = abrufZustand(item, plattform);

  switch (zustand) {
    case 'leer':
      return { iconName: 'check', klasse: ' is-empty', title: '', label: `${name}-Daten abrufen` };
    case 'fehler':
      return { iconName: 'exclamation-triangle', klasse: ' is-error', title: `Abruf fehlgeschlagen: ${fehler}`, label: 'Erneut versuchen' };
    case 'abgerufen':
      return {
        iconName: 'refresh',
        klasse: ' is-refresh',
        title: `Stand: ${formatStand(stand)} · frisch bei ${name} abrufen`,
        label: `${name}-Daten frisch abrufen`,
      };
    default:
      return { iconName: 'check', klasse: '', title: `${name}-Daten abrufen (bekannte Creator kommen aus dem Pool)`, label: `${name}-Daten abrufen` };
  }
}

/**
 * Abruf-Button. Immer im Markup, sonst springt die Zellenbreite, sobald ein Link gesetzt ist.
 * Ohne Link bleibt er hidden.
 *
 * @param {{iconName?: string}} [opts] iconName: festes Icon statt des Zustands-Icons (die Zelle
 *   zeigt immer den Refresh-Pfeil, der Drawer Haekchen und Warndreieck)
 */
export function renderAbrufButton(item = {}, plattform = 'instagram', { iconName } = {}) {
  const hatLink = !!item[profilPlattform(plattform).linkFeld];
  const z = buttonZustand(item, plattform);
  return `<button type="button"
    class="profil-abruf-btn${z.klasse}"
    data-profil-abruf="${plattform}"
    data-item-id="${escapeHtml(item.id)}"
    title="${escapeHtml(z.title)}"
    aria-label="${escapeHtml(z.label)}"
    ${hatLink ? '' : 'hidden disabled'}>${icon(iconName || z.iconName)}</button>`;
}

/**
 * Rechte Seite der Zelle: der Abruf-Button. Ohne Link ist er da, aber hidden, damit sich
 * die Zellenbreite nicht verschiebt. Das Profil oeffnet der Chip links, nicht ein eigener Button.
 */
export function renderProfilAktionen(item = {}, plattform = 'instagram') {
  return renderAbrufButton(item, plattform, { iconName: 'refresh' });
}

/**
 * Zeile unter dem Handle: Stand des letzten Abrufs, "Nicht abgerufen" oder der Fehlergrund.
 * Hover auf den Abruf-Button und der Ladezustand tauschen den Text per CSS gegen die Aktion.
 */
function renderStandZeile(item, plattform) {
  const { zustand, fehler, stand } = abrufZustand(item, plattform);
  const z = {
    fehler: { klasse: 'is-fehler', text: fehler, aktion: 'Erneut abrufen' },
    abgerufen: { klasse: 'is-abgerufen', text: stand && formatStandKurz(stand), aktion: 'Frisch abrufen' },
  }[zustand] || { klasse: 'is-offen', text: 'Nicht abgerufen', aktion: 'Daten abrufen' };

  return `<span class="chip-cell__stand ${z.klasse}">
    <span class="chip-cell__stand-text">${escapeHtml(z.text)}</span>
    <span class="chip-cell__stand-aktion">${z.aktion}</span>
    <span class="chip-cell__stand-laden">Wird abgerufen…</span>
  </span>`;
}

/**
 * Inhalt des Chips: "Instagram-Profil" als Link (bei einem Profil-Link; Beitraege behalten ihre
 * Beschriftung) plus Stand-Zeile. Ohne Link leer, dann bleibt der Platzhalter sichtbar.
 */
export function renderProfilChip(item, plattform) {
  const url = item?.[profilPlattform(plattform).linkFeld] || '';
  if (!url) return '';
  const handle = profilHandle(item, plattform);
  return renderPlatformChip(url, handle, {
    ohneIcon: true,
    label: profilChipLabel(url, plattform),
    // Ein Handle ohne Schema wuerde sonst als relativer Link /castings/<handle> oeffnen
    href: socialHref(url, plattform),
    linkTitle: handle ? `@${handle} · in neuem Tab öffnen` : 'In neuem Tab öffnen'
  }) + renderStandZeile(item, plattform);
}

export function renderProfilZelle(item, plattform) {
  const p = profilPlattform(plattform);

  return renderChipCell({
    name: p.zelle,
    id: item.id,
    className: 'chip-cell--profil-abruf',
    input: {
      className: 'links-compact-input',
      value: item[p.linkFeld] || '',
      placeholder: p.platzhalter,
      ariaLabel: `${p.name}-Link`,
      attrs: {
        'data-field': p.linkFeld,
        'data-item-id': item.id
      }
    },
    chip: renderProfilChip(item, plattform),
    action: renderProfilAktionen(item, plattform)
  });
}

export function applyProfilZelleState(cell, item, plattform) {
  if (!cell) return;

  applyChipCellState(cell, {
    value: item?.[profilPlattform(plattform).linkFeld] || '',
    chip: renderProfilChip(item, plattform)
  });

  const slot = cell.querySelector('[data-chip-cell-action]');
  if (slot) slot.innerHTML = renderProfilAktionen(item, plattform);
}

export function findProfilZelle(itemId, plattform) {
  return findChipCell(profilPlattform(plattform).zelle, itemId);
}
