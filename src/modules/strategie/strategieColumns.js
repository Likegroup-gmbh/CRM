// strategieColumns.js
// Sichtbarkeit der festen Spalten in der Strategie-Detail-Tabelle.
//
// strategie.hidden_columns enthaelt "custom:{uuid}" und fuer die festen Spalten:
//   "fixed:{key}"       -> Spalte ist ausgeblendet
//   "show:fixed:{key}"  -> Spalte ist eingeblendet
// Jeder Toggle schreibt einen Eintrag (ADR 0098). Ohne Eintrag gilt der Default:
// alle festen Spalten sind sichtbar, ausser DEFAULT_HIDDEN und die Funnel-Stufe
// (nur in Paid-Linien oder mit gesetzten Werten, siehe funnelSpalteStandardSichtbar).

import { funnelSpalteStandardSichtbar } from './strategieFunnelOptions.js';
import { istSichtbar, setzeSichtbar } from '../../core/table/spaltenSichtbarkeit.js';

// Reihenfolge = Standard-Spaltenfolge der Tabelle (Entwurf O4).
export const STRATEGIE_FIXED_COLUMNS = Object.freeze([
  { key: 'creator', label: 'Creator' },
  { key: 'konzept', label: 'Konzept' },
  { key: 'hook', label: 'Hook' },
  { key: 'beschreibung', label: 'Beschreibung' },
  { key: 'produkt', label: 'Produkt' },
  { key: 'kundenfeedback', label: 'Kundenfeedback' },
  { key: 'entscheidung', label: 'Entscheidung' },
  { key: 'bild', label: 'Bild' },
  { key: 'plattform', label: 'Plattform' },
  { key: 'persona', label: 'Persona' },
  { key: 'funnel', label: 'Funnel-Stufe' },
  { key: 'dauer', label: 'Dauer' },
  { key: 'umsetzungsvorgabe', label: 'Umsetzungsvorgabe' },
  { key: 'kundenadaption', label: 'Kundenadaption' },
  { key: 'transkript', label: 'Transkript' },
  { key: 'caption', label: 'Caption' },
  { key: 'anmerkung', label: 'Anmerkung Kunde' },
  { key: 'prio', label: 'Prio' },
  { key: 'status', label: 'Status' },
  { key: 'umgesetzt', label: 'Umsetzen' }
]);

// Nur fuer neue Spalten erweitern. Bestehende Keys nicht aendern, sonst kippt die
// Ansicht ueberall dort, wo nie umgeschaltet wurde (SpaltenStandardsEingefroren.test.js).
// Die langen Textfelder liegen im Videoidee-Drawer; die Tabelle bleibt schlank.
// Bild bis Umsetzen zeigt Entwurf O4 nicht mehr. Sie bleiben ueber „Spalten“ einblendbar.
export const DEFAULT_HIDDEN = new Set([
  'umsetzungsvorgabe',
  'kundenadaption',
  'transkript',
  'caption',
  'anmerkung',
  'bild',
  'plattform',
  'persona',
  'dauer',
  'prio',
  'status',
  'umgesetzt'
]);

/**
 * Kontext fuer Spalten, deren Default vom Konzept abhaengt.
 * @returns {{ funnelStandardSichtbar: boolean }}
 */
export function buildColumnContext(strategie, items = []) {
  return { funnelStandardSichtbar: funnelSpalteStandardSichtbar(strategie, items) };
}

export function isDefaultHidden(key, context) {
  if (key === 'funnel') return !context?.funnelStandardSichtbar;
  return DEFAULT_HIDDEN.has(key);
}

export function fixedColumnHiddenKey(key) {
  return `fixed:${key}`;
}

export function fixedColumnShownKey(key) {
  return `show:fixed:${key}`;
}

export function isFixedColumnVisible(hiddenColumns, key, context = null) {
  return istSichtbar(hiddenColumns, fixedColumnHiddenKey(key), !isDefaultHidden(key, context));
}

/** Neue hidden_columns-Liste nach einem Toggle, genau ein Eintrag pro Spalte. */
export function setFixedColumnVisibility(hiddenColumns, key, visible) {
  return setzeSichtbar(hiddenColumns, fixedColumnHiddenKey(key), visible);
}
