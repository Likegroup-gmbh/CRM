// dashboardZugangHtml.js
// Markup des Tabs „Dashboard-Zugang“ (Paper 09 · Dashboard-Zugang): Zugangsleiste in vier Zuständen,
// Kooperationen mit Suche und Statusfilter, Teilnehmer. Aktionen tragen data-aktion, siehe dashboardZugangTab.js.

import { escapeHtml } from '../../../core/format.js';
import { icon } from '../../../core/icons/IconSystem.js';
import { renderVerknuepfungPill } from '../../../core/ui/verknuepfungPill.js';
import { renderTableIdentity } from '../../../core/format/tableIdentity.js';
import { FILTER_OPTIONEN, FREIGABE_LABEL, linkAnzeige } from './dashboardZugangModell.js';

const zwei = (n) => String(n).padStart(2, '0');

export function datumText(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '—';
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function zeitText(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '—';
  return `${datumText(iso)}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

function knopf(aktion, text, { iconName = '', klasse = 'mdc-btn--cancel', extra = '' } = {}) {
  const bild = iconName ? icon(iconName, { size: 16 }) : '';
  return `<button type="button" class="mdc-btn ${klasse} mdc-btn--sm" data-aktion="${aktion}"${extra}>${bild}<span>${escapeHtml(text)}</span></button>`;
}

function leiste(badge, mitte, rechts) {
  return `
    <div class="dzugang__leiste">
      <div class="dzugang__links">
        <span class="dzugang__titel">Dashboard-Zugang</span>
        ${badge}
        ${mitte}
      </div>
      <div class="dzugang__rechts">${rechts}</div>
    </div>`;
}

function aktivLeiste(zugang) {
  const link = `${window.location.origin}/c/${zugang.token}`;
  return leiste(
    '<span class="status-badge success">Aktiv</span>',
    `<span class="dzugang__link" title="${escapeHtml(link)}">${icon('lock-closed', { size: 14 })}<span>${escapeHtml(linkAnzeige(zugang.token))}</span></span>
     ${knopf('link-kopieren', 'Link kopieren', { iconName: 'link-kopieren', extra: ` data-link="${escapeHtml(link)}"` })}
     <span class="dzugang__hinweis">Code erstellt am ${datumText(zugang.code_erstellt_am || zugang.created_at)} · ein neuer Code macht den alten ungültig</span>`,
    `${knopf('neuer-code', 'Neuer Code', { iconName: 'arrow-path', klasse: 'mdc-btn--ghost' })}
     ${knopf('widerrufen', 'Zugang widerrufen', { iconName: 'no-symbol', klasse: 'mdc-btn--ghost dzugang__gefahr' })}`
  );
}

/** Die Zugangsleiste passend zum Zustand aus zugangsZustand(). */
export function zugangsleisteHtml(daten) {
  const { zustand } = daten;
  if (zustand.art === 'aktiv') return aktivLeiste(zustand.zugang);
  if (zustand.art === 'management') {
    const firma = daten.management?.firmenname || 'Management';
    return leiste(
      '<span class="status-badge success">Aktiv</span>',
      `<span class="dzugang__hinweis">Zugang über Management ${escapeHtml(firma)}. Link und Code verwaltest du in der Management-Akte.</span>`,
      knopf('anlegen', 'Eigenen Zugang anlegen', { iconName: 'plus' })
    );
  }
  if (zustand.art === 'widerrufen') {
    return leiste(
      '<span class="status-badge danger">Widerrufen</span>',
      `<span class="dzugang__hinweis">Widerrufen am ${datumText(zustand.zugang.revoked_at)}. Der alte Link funktioniert nicht mehr.</span>`,
      knopf('anlegen', 'Neuen Zugang anlegen', { iconName: 'plus' })
    );
  }
  return leiste(
    '<span class="status-badge inactive">Kein Zugang</span>',
    '<span class="dzugang__hinweis">Noch kein Zugang. Er entsteht auch beim ersten Freischalten einer Kooperation.</span>',
    knopf('anlegen', 'Zugang anlegen', { iconName: 'plus' })
  );
}

function abschnitt(titel, anzahl, rechts = '') {
  return `
    <div class="dzugang__abschnitt">
      <div class="dzugang__abschnitt-titel"><span>${escapeHtml(titel)}</span><span class="dzugang__anzahl">${anzahl}</span></div>
      ${rechts}
    </div>`;
}

function filterHtml(status) {
  const aktiv = FILTER_OPTIONEN.find(o => o.id === status) || FILTER_OPTIONEN[0];
  return `
    <div class="filter-dropdown-container dzugang__filter">
      <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-aktion="filter" aria-expanded="false" aria-haspopup="true">
        ${icon('filter-linien', { size: 16 })}<span>${status ? escapeHtml(aktiv.label) : 'Filter'}</span>
      </button>
      <div class="filter-dropdown" data-filter-menue>
        <div class="filter-dropdown-header"><span class="filter-dropdown-title">Creator-Dashboard</span></div>
        <div class="filter-dropdown-body">
          ${FILTER_OPTIONEN.map(o => `
            <div class="filter-option${o.id === status ? ' active' : ''}" role="button" data-filter-status="${o.id}" aria-pressed="${o.id === status}">
              <span class="filter-option-label">${escapeHtml(o.label)}</span>${o.id === status ? icon('check') : ''}
            </div>`).join('')}
        </div>
      </div>
    </div>`;
}

export function kooperationenKopfHtml(anzahl, { suche, status }) {
  return abschnitt('Kooperationen', anzahl, `
    <div class="dzugang__werkzeuge">
      <label class="dzugang__suche">${icon('search', { size: 14 })}
        <input type="search" data-suche placeholder="Kooperation suchen…" aria-label="Kooperation suchen" value="${escapeHtml(suche)}">
      </label>
      ${filterHtml(status)}
    </div>`);
}

function pill(kind, label, id) {
  return renderVerknuepfungPill({ kind, label, href: `/${kind}/${id}`, attrs: `data-navigate data-table="${kind}" data-id="${id}"` });
}

function freigabeZelle(z) {
  const klasse = z.status === 'frei' ? 'success' : z.status === 'gesperrt' ? 'danger' : 'inactive';
  const titel = z.gesperrtAm ? ` title="Gesperrt am ${datumText(z.gesperrtAm)}"` : '';
  return `<span class="status-badge ${klasse}"${titel}>${FREIGABE_LABEL[z.status]}</span>`;
}

function zeileHtml(z, mitCreator) {
  const aktion = z.status === 'frei'
    ? knopf('sperren', 'Sperren', { extra: ` data-id="${z.id}"` })
    : knopf('freischalten', 'Freischalten', { extra: ` data-id="${z.id}"` });
  const vertragKlasse = z.vertrag.key === 'unterschrieben' ? ' dzugang__punkt--ok' : '';
  return `
    <tr>
      ${mitCreator ? `<td>${z.creatorId ? pill('creator', z.creatorName || 'Creator', z.creatorId) : '—'}</td>` : ''}
      <td>${pill('kooperation', z.name, z.id)}</td>
      <td>${z.kampagneId ? pill('kampagne', z.kampagne || 'Kampagne', z.kampagneId) : '—'}</td>
      <td><span class="dzugang__vertrag"><span class="dzugang__punkt${vertragKlasse}"></span>${escapeHtml(z.vertrag.label)}</span></td>
      <td>${freigabeZelle(z)}</td>
      <td>${z.seit ? datumText(z.seit) : '—'}</td>
      <td>${aktion}</td>
    </tr>`;
}

export function kooperationenTabelleHtml(zeilen, { mitCreator = false, gefiltert = false } = {}) {
  const spalten = mitCreator ? 7 : 6;
  const leer = gefiltert ? 'Keine Kooperation passt zu Suche oder Filter.' : 'Noch keine Kooperationen.';
  return `
    <div class="data-table-container">
      <table class="data-table dzugang__tabelle">
        <thead><tr>
          ${mitCreator ? '<th>Creator</th>' : ''}
          <th>Kooperation</th><th>Kampagne</th><th>Vertrag</th><th>Creator-Dashboard</th><th>Freigeschaltet seit</th><th>Aktionen</th>
        </tr></thead>
        <tbody>
          ${zeilen.length ? zeilen.map(z => zeileHtml(z, mitCreator)).join('') : `<tr><td colspan="${spalten}" class="dzugang__leer">${leer}</td></tr>`}
        </tbody>
      </table>
    </div>`;
}

export function teilnehmerHtml(teilnehmer, { hinweis = '' } = {}) {
  const zeilen = teilnehmer.map(t => `
    <tr>
      <td>${renderTableIdentity({ name: t.name })}</td>
      <td>${escapeHtml(t.rolle)}</td>
      <td>${zeitText(t.zuletzt)}</td>
    </tr>`).join('');
  return `
    ${abschnitt('Teilnehmer', teilnehmer.length, hinweis ? `<span class="dzugang__hinweis">${escapeHtml(hinweis)}</span>` : '')}
    <div class="data-table-container">
      <table class="data-table dzugang__tabelle">
        <thead><tr><th>Teilnehmer</th><th>Rolle</th><th>Zuletzt geöffnet</th></tr></thead>
        <tbody>${zeilen || '<tr><td colspan="3" class="dzugang__leer">Noch hat niemand das Dashboard geöffnet.</td></tr>'}</tbody>
      </table>
    </div>`;
}
