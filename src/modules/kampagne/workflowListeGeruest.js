// workflowListeGeruest.js
// Rechter Slot der Workflow-Tab-Zeile (Listen-Dropdown, Ansicht-Umschalter), je Tab einer.
// Das CSS zeigt nur den Slot des aktiven Tabs, beim Wechsel wird nichts geleert.
// Was nur an Rechten oder der URL hängt, steht schon vor dem Laden als Gerüst drin.

import { geruestHtml } from './workflowChromeGeruest.js';
import { renderKonzeptAnsichtSwitch } from './konzeptAnsicht.js';
import { listeSlot } from './linienScope.js';
import { ansichtFromSearch } from '../video-browser/videoBrowserLogic.js';
import { viewSwitchHtml } from '../video-browser/videoBrowserRenderShowcase.js';
import { sucheFeldHtml } from '../video-browser/videoBrowserSucheAnsicht.js';

/** Tabs, die den rechten Slot der Tab-Zeile nutzen. */
export const LISTE_TABS = ['briefing', 'produkte', 'personas', 'casting', 'konzepte', 'skripte', 'videos', 'auswertung'];

export function renderListeGeruest(tab, detail) {
  if (tab === 'konzepte') return geruestHtml(renderKonzeptAnsichtSwitch(detail));
  if (tab === 'videos') {
    const ansicht = ansichtFromSearch(typeof window !== 'undefined' ? window.location.search : '');
    return geruestHtml(`${sucheFeldHtml()}${viewSwitchHtml(ansicht)}`);
  }
  return '';
}

/** Slots für die sichtbaren Tabs, gefüllt mit ihrem Gerüst. */
export function renderListeSlots(tabIds, detail) {
  return LISTE_TABS
    .filter(tab => tabIds.includes(tab))
    .map(tab => `<div class="kampagne-workflow-tabs__liste" data-workflow-liste-slot data-chrome="${tab}">${renderListeGeruest(tab, detail)}</div>`)
    .join('');
}

/** Slot eines Tabs zurück aufs Gerüst (der Tab hat seine Live-Steuerung abgebaut). */
export function restoreListeGeruest(tab, detail) {
  const slot = listeSlot(tab);
  if (slot?.dataset.chrome === tab) slot.innerHTML = renderListeGeruest(tab, detail);
}
