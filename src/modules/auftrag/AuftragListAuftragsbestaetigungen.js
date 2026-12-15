// AuftragListAuftragsbestaetigungen.js
// Spalte "Auftragsbestätigungen" der Auftragsliste (Prototype-Mixin): Laden je Seite,
// Zelle und Drawer. Ohne Datei "PDF hinzufügen", eine Datei als Pill, ab zwei ein Dropdown.

import { AuftragList } from './AuftragListCore.js';
import { AuftragsbestaetigungDrawer } from './AuftragsbestaetigungDrawer.js';
import {
  ladeAuftragsbestaetigungen,
  istPdf,
  darfAuftragsbestaetigungenHochladen
} from './logic/auftragsbestaetigungen.js';
import { dokumentQuelle } from '../../core/ablage/dokumentAblage.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { entityIcon } from '../../core/icons/entityIcons.js';
import {
  renderVerknuepfungPill,
  renderVerknuepfungPillStatisch,
  renderVerknuepfenPill
} from '../../core/ui/verknuepfungPill.js';
import { renderVerknuepfungDropdown, schliesseVerknuepfungDropdown } from '../../core/ui/verknuepfungDropdown.js';

const DRAWER_ATTR = 'data-auftragsbestaetigung-drawer';
const HINZUFUEGEN = 'PDF hinzufügen';

const dateiKind = (dok) => (istPdf(dok) ? 'pdf' : 'document');
const dateiName = (dok) => dok?.dateiname || 'Datei';

function dateiLink(dok) {
  const q = dokumentQuelle('auftragsdokument', dok);
  if (!q?.url) return renderVerknuepfungPillStatisch({ kind: dateiKind(dok), label: dateiName(dok) });
  const sp = q.quelle === 'sharepoint' && dok.id
    ? ` data-ablage-dokument="auftragsdokument:${escapeHtml(dok.id)}"`
    : '';
  return renderVerknuepfungPill({
    kind: dateiKind(dok),
    label: dateiName(dok),
    href: q.url,
    attrs: `target="_blank" rel="noopener noreferrer"${sp}`
  });
}

function drawerPill(dok, auftragId) {
  const name = escapeHtml(dateiName(dok));
  return `<button type="button" class="verknuepfung-pill" ${DRAWER_ATTR}="${escapeHtml(auftragId)}" title="${name}">`
    + `${entityIcon(dateiKind(dok), { className: 'verknuepfung-pill__icon' })}`
    + `<span class="verknuepfung-pill__label">${name}</span></button>`;
}

function hinzufuegenAktion(auftragId) {
  return `<button type="button" class="verknuepfung-popover__aktion" ${DRAWER_ATTR}="${escapeHtml(auftragId)}">`
    + `${icon('plus-sign')}<span>${HINZUFUEGEN}</span></button>`;
}

AuftragList.prototype.loadAuftragsbestaetigungenMap = async function(auftragIds) {
  try {
    return await ladeAuftragsbestaetigungen(auftragIds);
  } catch (error) {
    console.warn('⚠️ Auftragsbestätigungen konnten nicht geladen werden:', error);
    return new Map();
  }
};

AuftragList.prototype.renderAuftragsbestaetigungenZelle = function(auftrag) {
  const dateien = auftrag?.auftragsbestaetigungen || [];
  const darf = darfAuftragsbestaetigungenHochladen();
  const id = String(auftrag?.id ?? '');

  if (dateien.length === 0) {
    return darf ? renderVerknuepfenPill({ label: HINZUFUEGEN, attrs: `${DRAWER_ATTR}="${escapeHtml(id)}"` }) : '-';
  }
  if (dateien.length === 1) {
    return darf ? drawerPill(dateien[0], id) : dateiLink(dateien[0]);
  }
  const allePdf = dateien.every(istPdf);
  return renderVerknuepfungDropdown(dateien.map(dateiLink), {
    kinds: [allePdf ? 'pdf' : 'document'],
    label: allePdf ? 'PDFs' : 'Dateien',
    aktionHtml: darf ? hinzufuegenAktion(id) : ''
  });
};

AuftragList.prototype._findAuftragRow = function(auftragId) {
  return (this._auftragRows || []).find((a) => String(a.id) === String(auftragId)) || null;
};

AuftragList.prototype.openAuftragsbestaetigungDrawer = function(auftragId) {
  const auftrag = this._findAuftragRow(auftragId);
  if (!auftrag || !darfAuftragsbestaetigungenHochladen()) return;
  this._abDrawer ||= new AuftragsbestaetigungDrawer();
  this._abDrawer.open(auftrag, (dokumente) => this.onAuftragsbestaetigungenGespeichert(auftrag.id, dokumente));
};

// Nur die eine Zelle neu zeichnen: aufgeklappte Teilrechnungen und Scrollposition bleiben.
AuftragList.prototype.onAuftragsbestaetigungenGespeichert = function(auftragId, dokumente) {
  const auftrag = this._findAuftragRow(auftragId);
  if (!auftrag) return;
  auftrag.auftragsbestaetigungen = dokumente;
  const zeile = [...document.querySelectorAll('#auftraege-table-body tr[data-id]')]
    .find((tr) => tr.dataset.id === String(auftragId));
  const zelle = zeile?.querySelector('td.col-auftragsbestaetigungen');
  if (zelle) zelle.innerHTML = this.renderAuftragsbestaetigungenZelle(auftrag);
};

AuftragList.prototype.bindAuftragsbestaetigungEvents = function() {
  this.unbindAuftragsbestaetigungEvents();
  const onClick = (e) => {
    const trigger = e.target.closest?.(`[${DRAWER_ATTR}]`);
    if (!trigger) return;
    e.preventDefault();
    schliesseVerknuepfungDropdown({ sofort: true });
    this.openAuftragsbestaetigungDrawer(trigger.getAttribute(DRAWER_ATTR));
  };
  document.addEventListener('click', onClick);
  this._abEventsCleanup = () => document.removeEventListener('click', onClick);
};

AuftragList.prototype.unbindAuftragsbestaetigungEvents = function() {
  this._abEventsCleanup?.();
  this._abEventsCleanup = null;
  this._abDrawer?.destroy();
  this._abDrawer = null;
};
