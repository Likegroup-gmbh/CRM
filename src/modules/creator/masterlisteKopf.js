// Kopf der Masterliste nach dem Zonenmodell (Paper „LikeBase · Creatordaten“, V2 · Masterliste):
// Z1 Topbar rechts Teilen (Ghost) · Bearbeiten (Secondary), Z2 Titel mit Beschreibung,
// Z4 Werkzeugleiste links Suche, Sortierung | Filter, Spalten, rechts nur „Creator hinzufügen“.

import { SearchInput } from '../../core/components/SearchInput.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { renderTeilenKnopf } from '../../core/components/shareTeilenKnopf.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { mountHeaderPageActions } from '../../core/navigation/headerPageActions.js';

export function renderMasterlisteSeitenAktionen({ listId, name, canManage }) {
  const teilen = renderTeilenKnopf({ entityType: 'creator_list', entityId: listId, entityName: name, id: 'btn-share-masterliste' });
  const bearbeiten = canManage
    ? renderSeitenButton({ label: 'Bearbeiten', icon: 'bearbeiten', variant: 'secondary', attrs: { 'data-action': 'edit-masterliste' } })
    : '';
  return `<div class="header-page-actions__group">${teilen}${bearbeiten}</div>`;
}

export function mountMasterlisteSeitenAktionen(opts) {
  mountHeaderPageActions(renderMasterlisteSeitenAktionen(opts));
}

export function renderMasterlisteTitel({ name, beschreibung, canManage }) {
  const nurAnsehen = canManage ? '' : `<span class="masterliste-nur-ansehen">${icon('eye')}Nur ansehen</span>`;
  const text = beschreibung ? `<p class="masterliste-beschreibung">${escapeHtml(beschreibung)}</p>` : '';
  return `
    <div class="masterliste-titel">
      <div class="masterliste-titel__zeile">
        <h1 class="masterliste-titel__name">${escapeHtml(name)}</h1>
        ${nurAnsehen}
      </div>
      ${text}
    </div>`;
}

export function renderMasterlisteWerkzeugleiste({ searchQuery, filterToggle, canManage }) {
  const spalten = canManage
    ? renderSeitenButton({
      label: 'Spalten',
      icon: 'spalten',
      title: 'Spalten ein- und ausblenden',
      attrs: { 'data-action': 'masterliste-spalten', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }
    })
    : '';
  const anlegen = canManage
    ? `<div class="kampagne-werkzeugleiste__rechts">${renderSeitenButton({ label: 'Creator hinzufügen', icon: 'hinzufuegen', variant: 'main', attrs: { 'data-action': 'add-masterliste-member' } })}</div>`
    : '';
  return `
    <div class="kampagne-werkzeugleiste masterliste-werkzeugleiste">
      <div class="kampagne-werkzeugleiste__links">
        ${SearchInput.render('masterliste-member', { placeholder: 'Creator in dieser Liste suchen...', currentValue: searchQuery })}
        ${filterToggle}
        ${spalten}
      </div>
      ${anlegen}
    </div>`;
}
