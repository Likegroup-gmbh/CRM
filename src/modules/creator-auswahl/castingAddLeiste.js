// castingAddLeiste.js
// „Creator hinzufügen“ im Produktionsflow: Die Leiste unten (Link einfügen, Aus Datenbank, Aus Excel)
// ist standardmäßig offen, der Main-Button in der Werkzeugleiste dann deaktiviert. Das X oben rechts
// an der Leiste schließt sie, der Button holt sie zurück und wird wieder deaktiviert.
// Der Zustand bleibt pro Browser erhalten. Auf der eigenen Casting-Seite gibt es weder Button
// noch X: dort bleibt die Leiste immer offen (Prototype-Mixin von CreatorAuswahlDetail).

import { renderSeitenButton } from '../../core/components/SeitenButton.js';

export const ADD_LEISTE_BUTTON_ID = 'btn-casting-add-leiste';
const STORAGE_KEY = 'casting-add-leiste-geschlossen';
const TITLE_OFFEN = 'Die Leiste zum Hinzufügen ist unten schon offen';
// Paper: Button SM / Main · deaktiviert (gray-100 statt schwarz mit Deckkraft)
const KLASSE_DEAKTIVIERT = 'mdc-btn--disabled';

/** Gemerkter Zustand: offen, solange nicht ausdrücklich geschlossen. */
export function addLeisteOffen() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'true';
  } catch {
    return true;
  }
}

function merkeAddLeiste(offen) {
  try {
    if (offen) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, 'true');
  } catch { /* privat */ }
}

/** Button gibt es im Flow, wenn die Leiste überhaupt gemountet wird (create und edit). */
export function zeigtAddLeisteButton(ctx = {}) {
  return Boolean(ctx.imFlow && ctx.canCreate && ctx.canEdit !== false);
}

/** Main-Button „Creator hinzufügen“, deaktiviert solange die Leiste offen ist. */
export function renderCreatorHinzufuegenButton({ offen = true } = {}) {
  return renderSeitenButton({
    id: ADD_LEISTE_BUTTON_ID,
    icon: 'hinzufuegen',
    label: 'Creator hinzufügen',
    variant: 'main',
    disabled: offen,
    klasse: offen ? KLASSE_DEAKTIVIERT : '',
    title: offen ? TITLE_OFFEN : ''
  });
}

function syncAddLeisteButton(detail) {
  const button = detail._q(`#${ADD_LEISTE_BUTTON_ID}`);
  if (!button) return;
  const offen = detail._addLeisteOffen();
  button.disabled = offen;
  button.classList.toggle(KLASSE_DEAKTIVIERT, offen);
  if (offen) {
    button.setAttribute('aria-disabled', 'true');
    button.title = TITLE_OFFEN;
  } else {
    button.removeAttribute('aria-disabled');
    button.removeAttribute('title');
  }
}

function setzeAddLeiste(detail, offen) {
  merkeAddLeiste(offen);
  detail.selectionBar?.setIdleOpen(offen);
  syncAddLeisteButton(detail);
}

/** Embedded im Kampagnen-Flow mit eigener Werkzeugleiste und Topbar. */
export function _imFlow() {
  return Boolean(this.embedded && this.chromeRoot && this.viewRoot && this.menuRoot);
}

export function _addLeisteOffen() {
  return !this._imFlow() || addLeisteOffen();
}

/** X an der Leiste: ausblenden, der Button ist wieder frei und bekommt den Fokus. */
export function schliesseAddLeiste() {
  setzeAddLeiste(this, false);
  this._q(`#${ADD_LEISTE_BUTTON_ID}`)?.focus();
}

/** Button „Creator hinzufügen“: Leiste zurück, Eingabefeld bereit. */
export function oeffneAddLeiste() {
  setzeAddLeiste(this, true);
  this._quickAddInput?.()?.focus();
}

export const castingAddLeisteMethods = {
  _imFlow,
  _addLeisteOffen,
  schliesseAddLeiste,
  oeffneAddLeiste
};
