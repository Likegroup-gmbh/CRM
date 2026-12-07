// Markup des Drawers "Produkt hinzufügen": oben ein neues Produkt per Link mit Mini-Preview,
// darunter der Produktbestand mit Mehrfachauswahl. Gerüst, Kopf, Footer und Buttons sind die
// gemeinsamen Drawer-Klassen; eigene Klassen regeln nur das Layout innerhalb des Bodys.

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { hinweisZeile, textZelle } from '../../core/ui/drawerTabelle.js';

export const DRAWER_ID = 'produkt-hinzufuegen-drawer';

const PREIS = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function geruestHtml({ unternehmenName = '' } = {}) {
  return `
    <div class="drawer-header">
      <div class="drawer-header-left">
        <h2 class="drawer-title" id="${DRAWER_ID}-titel">Produkt hinzufügen</h2>
        <p class="drawer-subtitle">Aus dem Bestand wählen oder neu anlegen</p>
      </div>
      <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
    </div>
    <div class="drawer-body produkt-hinzufuegen">
      <section class="produkt-hinzufuegen__neu" aria-labelledby="${DRAWER_ID}-link-label">
        <div class="produkt-hinzufuegen__kopf">
          <label class="form-label" id="${DRAWER_ID}-link-label" for="${DRAWER_ID}-link">Neues Produkt per Link</label>
          <span class="produkt-hinzufuegen__hinweis">Einfügen genügt</span>
        </div>
        <input type="url" id="${DRAWER_ID}-link" class="form-input" data-link inputmode="url" autocomplete="off"
               placeholder="Link zur Produktseite einfügen">
        <article class="produkt-link-vorschau" data-vorschau aria-live="polite" hidden></article>
      </section>
      <div class="produkt-hinzufuegen__trenner" role="separator">oder aus dem Bestand wählen</div>
      <section class="produkt-hinzufuegen__bestand" data-bestand aria-labelledby="${DRAWER_ID}-bestand-label">
        <div class="produkt-hinzufuegen__kopf">
          <span class="form-label" id="${DRAWER_ID}-bestand-label">Produktbestand</span>
          <span class="produkt-hinzufuegen__hinweis" data-bestand-bezug>${esc(unternehmenName)}</span>
        </div>
        <div class="tag-input-container produkt-hinzufuegen__suche">
          <div class="tag-input-wrapper">
            <div class="selected-tags" data-chips></div>
            <input type="search" class="tag-input" data-suche autocomplete="off"
                   placeholder="Produkte suchen und auswählen …" aria-label="Produktbestand durchsuchen">
            <button type="button" class="clear-input-btn produkt-hinzufuegen__leeren" data-suche-leeren
                    aria-label="Suche leeren" title="Suche leeren" hidden>${icon('x-mark')}</button>
          </div>
        </div>
        <p class="drawer-tabelle-kopf__meta" data-meta hidden><span data-zaehler></span></p>
        <div class="drawer-tabelle">
          <table aria-labelledby="${DRAWER_ID}-bestand-label">
            <colgroup><col class="drawer-tabelle__auswahl"><col style="width: 40%"><col></colgroup>
            <thead>
              <tr>
                <th class="drawer-tabelle__auswahl" scope="col">
                  <input type="checkbox" data-alle aria-label="Alle sichtbaren Produkte auswählen">
                </th>
                <th scope="col">Produkt</th>
                <th scope="col">Beschreibung</th>
              </tr>
            </thead>
            <tbody data-liste>
              ${hinweisZeile('Lade Produkte …', 3)}
            </tbody>
          </table>
        </div>
        <p class="produkt-hinzufuegen__hinweis produkt-hinzufuegen__pausiert" data-pausiert hidden>
          Link eingefügt – Auswahl aus dem Bestand ist pausiert
        </p>
      </section>
    </div>
    <div class="drawer-footer produkt-hinzufuegen__footer">
      <p class="produkt-hinzufuegen__status" role="status" data-status>Nichts ausgewählt</p>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-action="close">
        <span class="mdc-btn__icon" aria-hidden="true">${icon('x-circle-filled')}</span>
        <span class="mdc-btn__label">Abbrechen</span>
      </button>
      <button type="button" class="mdc-btn mdc-btn--create" data-action="hinzufuegen" disabled>
        <span class="mdc-btn__icon mdc-btn__icon--check" aria-hidden="true">${icon('check-filled')}</span>
        <span class="mdc-btn__label" data-aktion-label>Hinzufügen</span>
      </button>
    </div>`;
}

export function bestandZeileHtml(produkt, gewaehlt) {
  const name = produkt.name || 'Ohne Namen';
  return `
    <tr class="drawer-tabelle__zeile${gewaehlt ? ' is-gewaehlt' : ''}">
      <td class="drawer-tabelle__auswahl">
        <input type="checkbox" data-produkt-id="${esc(produkt.id)}" aria-label="${esc(name)} auswählen"${gewaehlt ? ' checked' : ''}>
      </td>
      ${textZelle(name, 'drawer-tabelle__name')}
      ${textZelle(produkt.kurzbeschreibung)}
    </tr>`;
}

export function bestandLeerHtml(text) {
  return hinweisZeile(text, 3);
}

export function chipHtml(produkt) {
  const name = produkt.name || 'Ohne Namen';
  return `
    <span class="tag-item" data-chip-id="${esc(produkt.id)}">
      ${esc(name)}
      <button type="button" class="tag-remove" data-chip-entfernen="${esc(produkt.id)}" aria-label="${esc(name)} abwählen">&times;</button>
    </span>`;
}

function preisText(vorschau) {
  if (vorschau?.preis == null) return '';
  const zeichen = vorschau.waehrung === 'EUR' ? '€' : vorschau.waehrung || '€';
  return `${PREIS.format(vorschau.preis)} ${zeichen}`;
}

function bilderText(anzahl) {
  if (!anzahl) return '';
  return anzahl === 1 ? '1 Bild gefunden' : `${anzahl} Bilder gefunden`;
}

/**
 * @param {{ zustand: 'laedt'|'fertig'|'leer', name?: string, shop: string, vorschau?: object,
 *           dublette?: object|null, nameBearbeiten?: boolean }} opts
 */
export function vorschauHtml({ zustand, name = '', shop, vorschau = null, dublette = null, nameBearbeiten = false }) {
  const bild = vorschau?.bildUrl
    ? `<img class="produkt-link-vorschau__bild" src="${esc(vorschau.bildUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="produkt-link-vorschau__bild" aria-hidden="true">${icon('photo')}</span>`;

  const meta = dublette
    ? ['Schon im Bestand']
    : [shop, preisText(vorschau), bilderText(vorschau?.bilderAnzahl)];
  if (zustand === 'laedt') meta.push('wird geladen …');

  const titel = nameBearbeiten && !dublette
    ? `<input type="text" class="form-input produkt-link-vorschau__name-feld" data-vorschau-name value="${esc(name)}" aria-label="Produktname">`
    : `<span class="produkt-link-vorschau__name">${esc(dublette?.name || name || shop)}</span>`;

  const aktion = dublette || nameBearbeiten
    ? ''
    : '<button type="button" class="produkt-hinzufuegen__aktion" data-name-aendern>Name ändern</button>';

  return `
    ${bild}
    <div class="produkt-hinzufuegen__text">
      ${titel}
      <span class="produkt-hinzufuegen__info">${meta.filter(Boolean).map(esc).join(' · ')}</span>
    </div>
    ${aktion}`;
}
