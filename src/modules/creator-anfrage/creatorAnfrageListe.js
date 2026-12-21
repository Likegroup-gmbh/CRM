// Empfängerliste im Drawer der Creator-Anfrage: Filter-Reiter, Sammel-Checkbox und eine
// flache Liste. Einträge desselben Managements stehen untereinander, die Adresswahl nur
// beim ersten. Reines HTML, die Events bindet creatorAnfrageDrawer.js per Delegation.

import { escapeHtml } from '../../core/format.js';
import { renderFilterSelect } from '../../core/filters/FilterSelect.js';
import { getSourcingStatusOption } from '../creator-auswahl/sourcingStatusOptions.js';
import { datumKurz, FILTER_OHNE, MODUS_NACHFASSEN } from './creatorAnfrageEmpfaenger.js';

const ANTWORT_LABEL = { interesse: 'Interesse', kein_interesse: 'Kein Interesse' };

/** System-Toggle (forms.css). Als span, weil die ganze Zeile das label ist. */
function schalter(attr, an, extra = '') {
  return `
    <span class="toggle-switch toggle-switch-small creator-anfrage-schalter">
      <input type="checkbox" ${attr}${an ? ' checked' : ''}${extra}>
      <span class="toggle-slider"></span>
    </span>`;
}

function personName(p) {
  return [p?.vorname, p?.nachname].filter(Boolean).join(' ');
}

function zeileMeta(zeile) {
  const teile = [];
  if (zeile.stand) {
    teile.push(`angefragt ${datumKurz(zeile.stand.letzte.datum)}${zeile.stand.anzahl > 1 ? ` (${zeile.stand.anzahl}×)` : ''}`);
    if (zeile.stand.antwort) teile.push(ANTWORT_LABEL[zeile.stand.antwort.antwort] || '');
  }
  if (!['offen', 'angefragt'].includes(zeile.status)) teile.push(getSourcingStatusOption(zeile.status)?.label || '');
  if (zeile.item.abgelehnt) teile.push('Kunde: abgelehnt');
  const text = teile.filter(Boolean).join(' · ');
  return `<span class="creator-anfrage-zeile__meta" title="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
}

export const FILTER_ATTR = 'data-anfrage-filter';

export const filterLabel = (o) => `${o.label} (${o.anzahl})`;

/** Optionen des Filter-Umschalters (Auswahl, Zähler) für paintSchalter. */
export const filterSchalterOptionen = (optionen) => optionen.map((o) => ({ value: o.id, label: filterLabel(o) }));

/**
 * System-Dropdown (FilterSelect) in der Zeile. Das Attribut sitzt am Wrapper, die Änderung
 * kommt als change-Event vom versteckten Input darin und wird im Drawer per closest() gelesen.
 */
function wahlHtml(attr, wert, titel, filter, value, options) {
  return `<span class="creator-anfrage-zeile__wahl" ${attr}="${escapeHtml(wert)}" title="${escapeHtml(titel)}">${renderFilterSelect(filter, value, options)}</span>`;
}

function adressWahl(managementId, ctx, wahl) {
  const management = ctx.managements[managementId];
  const personen = Object.values(ctx.ansprechpartner).filter((p) => p.management_id === managementId && p.email);
  if (!personen.length) return `<span class="creator-anfrage-zeile__mail">${escapeHtml(management?.email || '')}</span>`;
  const aktuell = managementId in (wahl.ansprechpartner || {})
    ? wahl.ansprechpartner[managementId]
    : management?.anfrage_ansprechpartner_id || '';
  // Die leere Option ist die allgemeine Adresse des Managements.
  return wahlHtml('data-ap-wahl', managementId, 'An wen beim Management? Allgemeine Adresse oder Ansprechpartner', {
    id: `creator-anfrage-ap-${managementId}`,
    label: 'Ansprechpartner',
    type: 'select',
    emptyLabel: management?.email || 'Allgemein (ohne E-Mail)',
    portal: true,
  }, aktuell, personen.map((p) => ({ value: p.id, label: `${personName(p) || p.email} · ${p.email}` })));
}

function managementName(zeile, ctx, modus) {
  const optionen = zeile.ziel.managementOptionen;
  if (!optionen?.length || modus === MODUS_NACHFASSEN) {
    return `<span class="creator-anfrage-zeile__firma" title="${escapeHtml(zeile.ziel.managementName)}">über <strong>${escapeHtml(zeile.ziel.managementName)}</strong></span>`;
  }
  return wahlHtml('data-management-wahl', zeile.id, 'Mehrere aktive Managements', {
    id: `creator-anfrage-mgmt-${zeile.id}`,
    label: 'Management',
    type: 'select',
    noEmpty: true,
    portal: true,
  }, zeile.ziel.managementId, optionen.map((id) => ({ value: id, label: `über ${ctx.managements[id]?.firmenname || 'Management'}` })));
}

function zielHtml(zeile, { ctx, wahl, modus, erste, buendel }) {
  const { ziel } = zeile;
  if (ziel.typ !== 'management') {
    const herkunft = ziel.quelle === 'eintrag' ? 'Mail aus dem Casting-Eintrag' : 'Mail am Creator';
    return `<span class="creator-anfrage-zeile__mail" title="${herkunft}">${escapeHtml(ziel.email)}</span>`;
  }
  const badge = buendel > 1
    ? `<span class="creator-anfrage-badge" title="Eine gebündelte Mail an das Management">${buendel} in 1 Mail</span>`
    : '';
  let adresse = '';
  if (erste) {
    adresse = modus === MODUS_NACHFASSEN
      ? `<span class="creator-anfrage-zeile__mail">${escapeHtml(ziel.email)}</span>`
      : adressWahl(ziel.managementId, ctx, wahl);
  }
  return `${managementName(zeile, ctx, modus)}${badge}${adresse}`;
}

function zeileHtml(zeile, auswahl, opts) {
  const an = auswahl.has(zeile.id);
  return `
    <li>
      <label class="creator-anfrage-zeile${an ? ' is-gewaehlt' : ''}${zeile.ziel.typ === 'management' && !opts.erste ? ' is-folge' : ''}">
        ${schalter(`data-zeile="${escapeHtml(zeile.id)}"`, an)}
        <span class="creator-anfrage-zeile__name" title="${escapeHtml(zeile.name)}">${escapeHtml(zeile.name)}</span>
        <span class="creator-anfrage-zeile__ziel">${zielHtml(zeile, opts)}</span>
        ${zeileMeta(zeile)}
      </label>
    </li>`;
}

function ohneMailZeile(zeile) {
  const anManagement = zeile.ziel.typ === 'management';
  return `
    <li>
      <div class="creator-anfrage-zeile creator-anfrage-zeile--ohne">
        <span></span>
        <span class="creator-anfrage-zeile__name" title="${escapeHtml(zeile.name)}">${escapeHtml(zeile.name)}</span>
        <span class="creator-anfrage-zeile__ziel">
          <input type="email" class="input input--sm" placeholder="${anManagement ? `Mail von ${escapeHtml(zeile.ziel.managementName)}` : 'mail@…'}"
            data-mail-fuer="${escapeHtml(zeile.id)}"
            data-mail-ziel="${anManagement ? 'management' : 'eintrag'}"
            ${anManagement ? `data-management-id="${escapeHtml(zeile.ziel.managementId)}"` : ''}>
        </span>
        <span class="creator-anfrage-zeile__meta">${anManagement ? 'Management ohne Mail' : ''}</span>
      </div>
    </li>`;
}

function leerText({ filter, modus, suche }) {
  if (suche) return 'Keine Treffer für die Suche.';
  if (modus === MODUS_NACHFASSEN) return filter === FILTER_OHNE ? '' : 'Niemand wartet gerade auf eine Antwort.';
  return 'Alle offenen Creator sind schon angefragt. Der Rest steht unter „Alle mit Mail“.';
}

/** Ausgewählte Einträge je Management: so viele Creator stehen in derselben Mail. */
function buendelJeManagement(alle, auswahl) {
  const zahl = new Map();
  for (const z of alle) {
    if (z.erreichbar && z.ziel.typ === 'management' && auswahl.has(z.id)) {
      zahl.set(z.ziel.managementId, (zahl.get(z.ziel.managementId) || 0) + 1);
    }
  }
  return zahl;
}

export function renderEmpfaengerListe({ zeilen, alle, auswahl, ctx, wahl, modus, filter, suche = '' }) {
  if (!zeilen.length) return `<p class="anschreiben-hint">${leerText({ filter, modus, suche: suche.trim() })}</p>`;
  if (filter === FILTER_OHNE) {
    return `
      <p class="anschreiben-hint">Mail eintragen und Enter drücken. Sie wird gespeichert und der Creator ausgewählt.</p>
      <ul class="creator-anfrage-zeilen">${zeilen.map(ohneMailZeile).join('')}</ul>`;
  }

  const gewaehlt = zeilen.filter((z) => auswahl.has(z.id)).length;
  const buendel = buendelJeManagement(alle, auswahl);
  const gesehen = new Set();
  const rows = zeilen.map((zeile) => {
    const key = zeile.ziel.typ === 'management' ? zeile.ziel.managementId : null;
    const erste = !key || !gesehen.has(key);
    if (key) gesehen.add(key);
    return zeileHtml(zeile, auswahl, { ctx, wahl, modus, erste, buendel: buendel.get(key) || 0 });
  });

  return `
    <label class="creator-anfrage-alle">
      ${schalter('data-alle', gewaehlt === zeilen.length, gewaehlt && gewaehlt < zeilen.length ? ' data-teil' : '')}
      <span>Alle ${zeilen.length} auswählen</span>
      <span class="creator-anfrage-alle__zahl">${gewaehlt} ausgewählt · Shift-Klick wählt einen Bereich</span>
    </label>
    <ul class="creator-anfrage-zeilen">${rows.join('')}</ul>`;
}
