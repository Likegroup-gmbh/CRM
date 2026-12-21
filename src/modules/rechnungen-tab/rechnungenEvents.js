// rechnungenEvents.js
// Listener des Tabs „Rechnungen“, alle an einem AbortSignal: Suche, Status-Tabs, Auswahl,
// Bezahlt-Toggle, Download je Zeile, Neue Rechnung, Popover und entityUpdated.

import { SearchInput } from '../../core/components/SearchInput.js';
import { speichereBezahltToggle } from '../rechnung/RechnungBezahltToggle.js';
import { belegeVon, ladeEinzeln } from '../rechnung/rechnungBelege.js';
import { bindRechnungPruefen } from '../rechnung/rechnungPruefung.js';
import { bindDownloadPopover } from './rechnungenDownload.js';
import { darfRechnungenSehen } from './rechnungenRecht.js';
import {
  downloadQuelle, kennzahlenAktualisieren, rechnungenNeuLaden, sichtbareRechnungen, SUCHE_ID, tabelleAktualisieren
} from './rechnungenPane.js';

const SUCHE_PAUSE_MS = 200;

function auswahlBinden(detail, pane, signal) {
  pane.addEventListener('change', (e) => {
    const z = detail._rechnungen;
    const einzeln = e.target.closest('.rechnungen-check');
    const alle = e.target.closest('.rechnungen-check-alle');
    if (!z || (!einzeln && !alle)) return;
    if (einzeln) {
      if (einzeln.checked) z.ausgewaehlt.add(einzeln.dataset.id);
      else z.ausgewaehlt.delete(einzeln.dataset.id);
    } else {
      const ids = sichtbareRechnungen(detail).map(r => r.id);
      ids.forEach(id => (alle.checked ? z.ausgewaehlt.add(id) : z.ausgewaehlt.delete(id)));
      pane.querySelectorAll('.rechnungen-check').forEach(cb => { cb.checked = alle.checked; });
    }
    const kopf = pane.querySelector('.rechnungen-check-alle');
    const boxen = [...pane.querySelectorAll('.rechnungen-check')];
    if (kopf && boxen.length) {
      const an = boxen.filter(cb => cb.checked).length;
      kopf.checked = an === boxen.length;
      kopf.indeterminate = an > 0 && an < boxen.length;
    }
    z.popover?.zeichnen();
  }, { signal });
}

async function zeileHerunterladen(detail, id) {
  const rechnung = detail._rechnungen?.daten?.rechnungen?.find(r => r.id === id);
  if (!rechnung) return;
  const { belege } = belegeVon([rechnung]);
  if (!belege.length) {
    window.toastSystem?.show?.('Keine PDF für diese Rechnung hinterlegt', 'warning');
    return;
  }
  await ladeEinzeln(belege);
}

/** Statuswechsel einer geladenen Rechnung ohne Neuladen; alles andere lädt neu. */
function aufAenderung(detail, e) {
  const info = e?.detail;
  if (info?.entity !== 'rechnung') return;
  const z = detail._rechnungen;
  const row = info.id && z?.daten?.rechnungen?.find(r => r.id === info.id);
  if (info.action === 'updated' && info.field === 'status' && row) {
    row.status = info.value;
    tabelleAktualisieren(detail);
    kennzahlenAktualisieren(detail);
    return;
  }
  void rechnungenNeuLaden(detail);
}

/** @returns {{ schliessen: () => void, zeichnen: () => void }} Popover-Steuerung */
export function bindRechnungenEvents(detail, pane, signal) {
  const inFlight = new Set();
  let suchTimer = null;
  signal.addEventListener('abort', () => clearTimeout(suchTimer));

  SearchInput.bind(SUCHE_ID, (wert) => {
    clearTimeout(suchTimer);
    suchTimer = setTimeout(() => {
      if (!detail._rechnungen) return;
      detail._rechnungen.suche = wert;
      tabelleAktualisieren(detail);
    }, SUCHE_PAUSE_MS);
  }, signal);

  pane.addEventListener('click', (e) => {
    const tab = e.target.closest('.rechnungen-status-tabs .tab-button[data-tab]');
    if (tab && detail._rechnungen && tab.dataset.tab !== detail._rechnungen.statusTab) {
      e.preventDefault();
      detail._rechnungen.statusTab = tab.dataset.tab;
      tabelleAktualisieren(detail);
      return;
    }
    if (e.target.closest('[data-rechnungen-neu]')) {
      e.preventDefault();
      window.navigateTo?.('/rechnung/new');
    }
  }, { signal });

  pane.addEventListener('change', (e) => {
    if (e.target?.classList?.contains('rechnung-bezahlt-toggle')) void speichereBezahltToggle(e.target, inFlight);
  }, { signal });

  auswahlBinden(detail, pane, signal);
  bindRechnungPruefen(signal);

  // Das Aktionsmenü kann außerhalb des Panes hängen (Portal), daher am Dokument
  document.addEventListener('click', (e) => {
    const item = e.target.closest('.action-item[data-action="download"]');
    if (!item || !darfRechnungenSehen()) return;
    if (!detail._rechnungen?.daten?.rechnungen?.some(r => r.id === item.dataset.id)) return;
    e.preventDefault();
    void zeileHerunterladen(detail, item.dataset.id);
  }, { signal });

  window.addEventListener('entityUpdated', (e) => aufAenderung(detail, e), { signal });

  return bindDownloadPopover(pane.querySelector('.rechnungen-download'), () => downloadQuelle(detail), signal);
}
