// rechnungenPane.js
// Tab „Rechnungen“ der Produktion (Paper „13 · Rechnungen · Kacheln Entwurf B“): oben die
// Kennzahlen, darunter eine eigene Werkzeugleiste (Suche, Filter, Herunterladen, Neue Rechnung),
// die Tabelle und unten die Status-Tabs. Die Werkzeugleiste der Seite ist auf diesem Tab
// ausgeblendet, weil die Kennzahlen über ihr stehen. Kunden und Gäste bekommen nichts.

import { SearchInput } from '../../core/components/SearchInput.js';
import { renderEmptyState } from '../../core/components/EmptyState.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { getWorkflowData, bumpPaneGen, isPaneGenCurrent, paneGeneration } from '../kampagne/KampagneDetailWorkflow.js';
import { mountPaneFilter, PANE_TABELLE_ATTR, paneFilter, unmountPaneFilter } from '../kampagne/workflowPaneFilter.js';
import { TAB_VIEW_ID } from '../kampagne/workflowChromeGeruest.js';
import { ladeRechnungen, linieDerSicht } from './rechnungenLaden.js';
import { renderRechnungenKennzahlen } from './rechnungenKennzahlen.js';
import { RECHNUNGEN_FILTER, rechnungenTabelleHtml, statusTabsHtml, sucheTrifft, vorgefiltert } from './rechnungenTabelle.js';
import { bindRechnungenEvents } from './rechnungenEvents.js';
import { sammelDateiname } from './rechnungenDownload.js';
import { darfRechnungenSehen, RECHNUNGEN_TAB } from './rechnungenRecht.js';

export const SUCHE_ID = 'rechnungen-tab';

const paneVon = () => document.getElementById(`workflow-pane-${RECHNUNGEN_TAB}`);

const zeigtKennzahlen = () => window.isAdmin?.() === true || window.isInvestor?.() === true;
const istAdmin = () => window.isAdmin?.() === true;
const darfAnlegen = () => istAdmin() || window.currentUser?.permissions?.rechnung?.can_edit === true;

function zustandVon(detail) {
  detail._rechnungen = detail._rechnungen || { suche: '', statusTab: 'alle', ausgewaehlt: new Set(), daten: null };
  return detail._rechnungen;
}

function filterVon(detail) {
  return paneFilter(detail, RECHNUNGEN_TAB, RECHNUNGEN_FILTER);
}

/** Zeilen der Tabelle: Suche, Status-Tab, Filterspalte. */
export function sichtbareRechnungen(detail) {
  const z = zustandVon(detail);
  return filterVon(detail).apply(vorgefiltert(z.daten?.rechnungen, z));
}

/** Grundlage der Tab-Zähler: alles außer dem Status-Tab selbst. */
function zaehlbasis(detail) {
  const z = zustandVon(detail);
  return filterVon(detail).apply((z.daten?.rechnungen || []).filter(r => sucheTrifft(r, z.suche)));
}

function filterAktiv(detail) {
  const z = zustandVon(detail);
  const alle = z.daten?.rechnungen?.length || 0;
  return Boolean(z.suche.trim()) || z.statusTab !== 'alle' || sichtbareRechnungen(detail).length !== alle;
}

/** Was der Download nimmt: die Auswahl, sonst die aktuelle Liste. */
export function downloadQuelle(detail) {
  const z = zustandVon(detail);
  const sichtbar = sichtbareRechnungen(detail);
  const auswahl = sichtbar.filter(r => z.ausgewaehlt.has(r.id));
  if (auswahl.length) {
    return { umfang: `Auswahl (${auswahl.length})`, rechnungen: auswahl, dateiname: 'Rechnungen – Auswahl.pdf' };
  }
  return {
    umfang: filterAktiv(detail) ? 'Aktuelle Liste' : 'Alle Rechnungen',
    rechnungen: sichtbar,
    dateiname: sammelDateiname(detail.lineTitle || detail.produktion?.name || detail.kampagneData?.kampagnenname)
  };
}

function werkzeugleisteHtml(z) {
  return `
    <div class="kampagne-werkzeugleiste rechnungen-werkzeugleiste">
      <div class="kampagne-werkzeugleiste__links">
        ${SearchInput.render(SUCHE_ID, { placeholder: 'Rechnung suchen...', currentValue: z.suche })}
        <div class="kampagne-tab-slot" id="${TAB_VIEW_ID[RECHNUNGEN_TAB]}"></div>
      </div>
      <div class="kampagne-werkzeugleiste__rechts">
        <div class="rechnungen-download">
          ${renderSeitenButton({ label: 'Herunterladen', icon: 'herunterladen', variant: 'ghost', attrs: { 'data-rechnungen-download': '', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } })}
          <div class="rechnungen-download__popover" role="dialog" aria-labelledby="rechnungen-download-titel" data-rechnungen-download-popover hidden></div>
        </div>
        ${darfAnlegen() ? renderSeitenButton({ label: 'Neue Rechnung anlegen', icon: 'hinzufuegen', variant: 'main', attrs: { 'data-rechnungen-neu': '' } }) : ''}
      </div>
    </div>`;
}

function leerHtml(detail) {
  return renderEmptyState({
    icon: 'invoice',
    title: 'Keine Rechnungen vorhanden',
    text: `Für ${linieDerSicht(detail) ? 'diese Linie' : 'diese Produktion'} wurden noch keine Creator-Rechnungen erfasst.`
  });
}

export function tabelleHtml(detail) {
  const z = zustandVon(detail);
  return rechnungenTabelleHtml(sichtbareRechnungen(detail), { isAdmin: istAdmin(), ausgewaehlt: z.ausgewaehlt });
}

function paneHtml(detail) {
  const z = zustandVon(detail);
  const { rechnungen, creatorKosten } = z.daten;
  const kennzahlen = zeigtKennzahlen() ? renderRechnungenKennzahlen(rechnungen, creatorKosten) : '';
  if (!rechnungen.length) {
    return `<div class="rechnungen-pane">${kennzahlen}${werkzeugleisteHtml(z)}<div class="rechnungen-leer">${leerHtml(detail)}</div></div>`;
  }
  const filter = filterVon(detail);
  filter.syncRows(rechnungen);
  return `
    <div class="rechnungen-pane">
      ${kennzahlen}
      ${werkzeugleisteHtml(z)}
      <div class="rechnungen-inhalt">${filter.renderLayout(tabelleHtml(detail))}</div>
      ${statusTabsHtml(zaehlbasis(detail), z.statusTab)}
    </div>`;
}

/** Nach jedem Tausch der Tabelle: Auswahl auf sichtbare Zeilen kürzen, Tab-Zähler und Popover neu. */
function nachTabelle(detail) {
  const z = zustandVon(detail);
  const sichtbar = new Set(sichtbareRechnungen(detail).map(r => r.id));
  for (const id of [...z.ausgewaehlt]) if (!sichtbar.has(id)) z.ausgewaehlt.delete(id);
  const tabs = paneVon()?.querySelector('.rechnungen-status-tabs');
  if (tabs) tabs.outerHTML = statusTabsHtml(zaehlbasis(detail), z.statusTab);
  z.popover?.zeichnen();
}

export function tabelleAktualisieren(detail) {
  const tabelle = paneVon()?.querySelector(`[${PANE_TABELLE_ATTR}]`);
  if (!tabelle || !zustandVon(detail).daten) return;
  tabelle.outerHTML = tabelleHtml(detail);
  nachTabelle(detail);
}

export function kennzahlenAktualisieren(detail) {
  const alt = paneVon()?.querySelector('.rechnungen-kennzahlen');
  const z = zustandVon(detail);
  if (alt && z.daten) alt.outerHTML = renderRechnungenKennzahlen(z.daten.rechnungen, z.daten.creatorKosten);
}

function aufraeumen(detail) {
  const z = detail._rechnungen;
  z?.ctrl?.abort();
  if (z) {
    z.ctrl = null;
    z.popover = null;
  }
  unmountPaneFilter(detail, RECHNUNGEN_TAB);
}

export function unmountRechnungenPane(detail) {
  bumpPaneGen(detail, RECHNUNGEN_TAB);
  aufraeumen(detail);
}

/** Neu laden (Löschen, Anlegen, Änderung woanders): Cache weg, ein laufender Mount verwirft sein Ergebnis. */
export async function rechnungenNeuLaden(detail) {
  if (detail._workflowData) delete detail._workflowData[RECHNUNGEN_TAB];
  bumpPaneGen(detail, RECHNUNGEN_TAB);
  await mountRechnungenPane(detail);
}

export async function mountRechnungenPane(detail) {
  const pane = paneVon();
  if (!pane) return;
  // Zweite Sperre neben der Tab-Liste: auch ein direkter Aufruf zeigt und lädt nichts
  if (!darfRechnungenSehen()) {
    pane.innerHTML = '';
    return;
  }
  aufraeumen(detail);
  const gen = paneGeneration(detail, RECHNUNGEN_TAB);
  const z = zustandVon(detail);
  if (!detail._workflowData?.[RECHNUNGEN_TAB]) {
    pane.innerHTML = '<div class="table-loading-container"><div class="table-loading-spinner"></div></div>';
  }
  try {
    z.daten = await getWorkflowData(detail, RECHNUNGEN_TAB, () => ladeRechnungen(detail));
  } catch (error) {
    console.error('❌ RECHNUNGEN: Laden fehlgeschlagen:', error);
    if (isPaneGenCurrent(detail, RECHNUNGEN_TAB, gen) && pane.isConnected) {
      pane.innerHTML = renderEmptyState({ icon: 'info', title: 'Fehler beim Laden', text: 'Die Rechnungen konnten nicht geladen werden.' });
    }
    return;
  }
  if (!isPaneGenCurrent(detail, RECHNUNGEN_TAB, gen) || !pane.isConnected) return;

  pane.innerHTML = paneHtml(detail);
  z.ctrl = new AbortController();
  z.popover = bindRechnungenEvents(detail, pane, z.ctrl.signal);
  mountPaneFilter(detail, RECHNUNGEN_TAB, () => tabelleHtml(detail), () => nachTabelle(detail));
}
