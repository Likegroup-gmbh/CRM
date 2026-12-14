// rechnungenRecht.js
// Wer den Tab „Rechnungen“ der Produktion sieht. Creator-Rechnungen sind intern:
// Kunden und Gäste nie, auch nicht über ?tab=rechnungen oder einen direkten Aufruf.
// Tab-Liste, Mount, Loader und Download prüfen alle diese eine Funktion.
// Die Datenbank sperrt Kunden zusätzlich per RLS.

import { canViewTab } from '../../core/TabUtils.js';

export const RECHNUNGEN_TAB = 'rechnungen';

export function darfRechnungenSehen() {
  if (typeof window === 'undefined') return false;
  // Ohne geladenes Rechtesystem lässt sich Kunde nicht ausschließen, also nein
  if (typeof window.isKunde !== 'function') return false;
  if (window.isKunde() === true || window.isGast?.() === true) return false;
  return canViewTab(RECHNUNGEN_TAB);
}

export function pruefeRechnungenRecht() {
  if (!darfRechnungenSehen()) throw new Error('Keine Berechtigung für Rechnungen');
}
