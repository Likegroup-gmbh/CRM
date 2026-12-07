// uploadAnsicht.js
// Liste oder Raster je Tab des Upload-Drawers, gemerkt im Browser.

import { renderSegmentSwitch } from '../../../core/components/SegmentSwitch.js';

const KEY = 'upload-drawer-ansicht';
const STANDARD = { video: 'liste', storys: 'liste', bilder: 'raster' };
export const ANSICHT_ID = 'upload-ansicht';

function gespeichert() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** @returns {'liste'|'raster'} */
export function ansichtFuer(tab) {
  const wert = gespeichert()[tab];
  return wert === 'liste' || wert === 'raster' ? wert : (STANDARD[tab] || 'liste');
}

export function ansichtMerken(tab, wert) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...gespeichert(), [tab]: wert }));
  } catch { /* privater Modus: Ansicht gilt nur bis zum Schließen */ }
}

export function ansichtSchalterHtml(wert) {
  return renderSegmentSwitch({
    id: ANSICHT_ID,
    value: wert,
    options: [
      { value: 'liste', label: 'Liste', icon: 'list' },
      // Wie überall in der LikeBase: "Grid" mit dem grid-Icon (z. B. Persona-Liste)
      { value: 'raster', label: 'Grid', icon: 'grid' },
    ],
  });
}
