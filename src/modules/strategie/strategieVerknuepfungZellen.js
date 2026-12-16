// strategieVerknuepfungZellen.js
// Creator- und Produkt-Zelle der Konzept-Tabelle: verknüpfte Pille mit x oder
// der Button „… verknüpfen“. Die Klick-Klassen (…-connect-btn, …-unlink-btn)
// bindet StrategieDetailTableEvents.

import { escapeHtml } from '../../core/format.js';
import { renderTableAvatar, renderTableIdentity } from '../../core/format/tableIdentity.js';
import { icon } from '../../core/icons/IconSystem.js';

function vollerName(person) {
  return person ? `${person.vorname || ''} ${person.nachname || ''}`.trim() : '';
}

/** Schlüssel für die Creator-Gruppe: gleiche Zuordnung = gleiche Gruppe, ohne Creator nie. */
export function creatorGruppenSchluessel(item) {
  if (item?.creator_auswahl_item_id) return `casting:${item.creator_auswahl_item_id}`;
  if (item?.creator_id) return `creator:${item.creator_id}`;
  const name = String(item?.creator_name || '').trim();
  return name ? `name:${name.toLowerCase()}` : '';
}

/**
 * Profilbild vor dem Creator-Namen: Thumb vor Hauptbild, sonst der Initial des Namens.
 * Quelle: Casting-Eintrag, dann dessen Creator, dann der Altbestand-Creator.
 * Ohne Zuordnung bleibt das Bild weg.
 */
function creatorAvatar(item) {
  const eintrag = item.casting_eintrag;
  const creator = eintrag?.creator || item.creator;
  const name = eintrag?.name || vollerName(creator) || item.creator_name || '';
  const url = eintrag?.profile_image_thumb_url || eintrag?.profile_image_url
    || creator?.profilbild_thumb_url || creator?.profilbild_url;
  return url || name ? renderTableAvatar({ url, name }) : '';
}

/** Creator-Zelle: Profilbild links, rechts die Verknuepfung (siehe creatorVerknuepfung). */
export function renderCreatorCell(detail, item, readonly) {
  return `<td class="cell-textarea col-creator">${renderTableIdentity({
    avatarHtml: creatorAvatar(item),
    nameHtml: `<div class="creator-cell">${creatorVerknuepfung(detail, item, readonly)}</div>`
  })}</td>`;
}

/**
 * Zeigt den zugeordneten Casting-Eintrag (neu) oder den Altbestand
 * (creator_id/creator_name, nur Anzeige). Der Plus-Button oeffnet den
 * Casting-Drawer, das x loest die Zuordnung. Freitext wird nicht mehr
 * geschrieben.
 */
function creatorVerknuepfung(detail, item, readonly) {
  const canEdit = !detail.isKunde && !readonly;
  const eintrag = item.casting_eintrag;

  if (item.creator_auswahl_item_id) {
    const name = eintrag?.name || vollerName(eintrag?.creator) || 'Unbekannt';
    const label = escapeHtml(name);

    const nameHtml = eintrag?.creator_id
      ? `<a href="/creator/${eintrag.creator_id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/creator/${eintrag.creator_id}')">${label}</a>`
      : label;

    const unlinkBtn = canEdit
      ? `<button type="button" class="creator-cell-btn creator-unlink-btn" data-item-id="${item.id}" title="Zuordnung lösen" aria-label="Zuordnung lösen">${icon('x-mark')}</button>`
      : '';

    return renderVerknuepftPill('creator', nameHtml, unlinkBtn);
  }

  // Altbestand: creator_id/creator_name nur noch Anzeige, kein Freitext-Input.
  // Mit Edit-Recht ist der Name der Button zum Zuordnen eines Casting-Eintrags.
  const legacyName = vollerName(item.creator) || item.creator_name || '';

  if (canEdit) {
    return renderVerknuepfenBtn('creator-connect-btn', item.id, 'creator', legacyName ? escapeHtml(legacyName) : 'Creator verknüpfen', 'Casting-Eintrag zuordnen');
  }

  return legacyName ? renderVerknuepftPill('creator', escapeHtml(legacyName)) : '<span class="strategie-cell-muted">–</span>';
}

/**
 * Creator-/Produkt-Zelle im Look der Tabellen-Selects (Persona, Funnel): ein Container
 * mit Icon und Text, der nur so breit ist wie sein Inhalt. Die Klick-Klasse
 * (…-connect-btn) hängt am Handler.
 */
export function renderVerknuepfenBtn(klasse, itemId, iconName, label, title = label) {
  return `<button type="button" class="creator-cell-select ${klasse}" data-item-id="${itemId}" title="${title}" aria-label="${title}">${icon(iconName)}<span class="table-select__label">${label}</span></button>`;
}

/** Verknüpfter Eintrag im selben Container: Icon, Name (ggf. Link), rechts das x zum Lösen. */
export function renderVerknuepftPill(iconName, nameHtml, unlinkBtn = '') {
  return `<div class="creator-cell-select">${icon(iconName)}<span class="table-select__label">${nameHtml}</span>${unlinkBtn}</div>`;
}

/**
 * Produkt-Zelle: ein Produkt aus dem Briefing der Produktion. Plus oeffnet
 * den Produkt-Drawer, x loest die Zuordnung.
 */
export function renderProduktCell(detail, item, readonly) {
  const canEdit = !detail.isKunde && !readonly;
  const name = (item.produkt?.name || '').trim();

  if (item.produkt_id) {
    const label = escapeHtml(name || 'Unbekannt');
    const nameHtml = `<a href="/produkt/${item.produkt_id}" class="table-link" onclick="event.preventDefault(); window.navigateTo('/produkt/${item.produkt_id}')">${label}</a>`;
    const unlinkBtn = canEdit
      ? `<button type="button" class="creator-cell-btn produkt-unlink-btn" data-item-id="${item.id}" title="Zuordnung lösen" aria-label="Zuordnung lösen">${icon('x-mark')}</button>`
      : '';

    return `
      <td class="cell-textarea col-produkt">
        <div class="creator-cell">${renderVerknuepftPill('cube', nameHtml, unlinkBtn)}</div>
      </td>
    `;
  }

  if (canEdit) {
    return `
      <td class="cell-textarea col-produkt">
        <div class="creator-cell">
          ${renderVerknuepfenBtn('produkt-connect-btn', item.id, 'cube', 'Produkt verknüpfen')}
        </div>
      </td>
    `;
  }

  return `
    <td class="cell-textarea col-produkt">
      <div class="creator-cell">
        <span class="strategie-cell-muted">–</span>
      </div>
    </td>
  `;
}
