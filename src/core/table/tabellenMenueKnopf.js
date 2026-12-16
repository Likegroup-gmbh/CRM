// tabellenMenueKnopf.js
// „Spalten“ und „Kategorien“ sind in allen Tabellen derselbe Knopf und öffnen ihr Menü
// (SpaltenMenue, KategorienMenue) am Knopf. Im ⋯-Menü heißen die Einträge genauso und
// öffnen das Menü am ⋯-Knopf. Was im Menü steht, liefert die Tabelle selbst.

import { renderSeitenButton } from '../components/SeitenButton.js';
import { renderToolbarMenuItem } from '../components/ToolbarMenu.js';
import { icon } from '../icons/IconSystem.js';
import { menuAnker, offenesMenuPortal } from '../actions/menuPortal.js';

export const SPALTEN_KNOPF = Object.freeze({
  icon: 'spalten',
  label: 'Spalten',
  title: 'Spaltenreihenfolge und Sichtbarkeit'
});

export const KATEGORIEN_KNOPF = Object.freeze({
  icon: 'kategorien',
  label: 'Kategorien',
  title: 'Kategorien verwalten'
});

const MENUE_ATTRS = { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' };

function renderKnopf(art, { id, attrs = {} }) {
  return renderSeitenButton({ id, ...art, attrs: { ...MENUE_ATTRS, ...attrs } });
}

function renderEintrag(art, { id }) {
  return renderToolbarMenuItem({ id, title: art.title, icon: icon(art.icon), label: art.label });
}

/** Ghost-Button „Spalten“ in der Werkzeugleiste. */
export function renderSpaltenKnopf({ id, attrs } = {}) {
  return renderKnopf(SPALTEN_KNOPF, { id, attrs });
}

/** Ghost-Button „Kategorien“ in der Werkzeugleiste. */
export function renderKategorienKnopf({ id, attrs } = {}) {
  return renderKnopf(KATEGORIEN_KNOPF, { id, attrs });
}

/** „Spalten“ im ⋯-Menü (eigene Seite ohne Werkzeugleiste). */
export function renderSpaltenMenuEintrag({ id } = {}) {
  return renderEintrag(SPALTEN_KNOPF, { id });
}

/** „Kategorien“ im ⋯-Menü. */
export function renderKategorienMenuEintrag({ id } = {}) {
  return renderEintrag(KATEGORIEN_KNOPF, { id });
}

/**
 * Menü unter `halter[schluessel]` am Auslöser umschalten. Ein zweiter Klick schließt.
 * Sonst wird es neu gebaut, damit neue eigene Spalten oder Kategorien erscheinen;
 * `behalten` darf ein vorhandenes Menü stattdessen wiederverwenden.
 * @param {object} halter
 * @param {string} schluessel
 * @param {() => {oeffne: Function, schliesse: Function, istOffen: Function, destroy: Function, portal: any}} erstelle
 * @param {Element} ausloeser  Knopf oder Eintrag im ⋯-Menü
 * @param {{ behalten?: (menue: object) => boolean }} [opts]
 */
export function umschalteTabellenMenue(halter, schluessel, erstelle, ausloeser, { behalten = null } = {}) {
  const anker = menuAnker(ausloeser);
  let menue = halter[schluessel];
  if (menue && behalten && !behalten(menue)) {
    menue.destroy();
    menue = null;
  }
  if (menue?.istOffen() && offenesMenuPortal(anker) === menue.portal) {
    menue.schliesse();
    return menue;
  }
  if (menue && !behalten) {
    menue.destroy();
    menue = null;
  }
  menue ||= erstelle();
  halter[schluessel] = menue;
  menue.oeffne(anker);
  return menue;
}
