// Button in der Kooperations-Breadcrumb. Dieselbe Sperre wie das
// Aktionsmenü der Kampagnen-Tabelle: intern, Bearbeitungsrecht, Creator da.

import { icon } from '../../core/icons/IconSystem.js';
import { darfRezensionSchreiben } from '../creator/rezension.js';

export const REZENSION_BUTTON_ID = 'btn-rezension-kooperation';

export function kooperationRezensionButtonHtml(kooperation) {
  if (!darfRezensionSchreiben() || !kooperation?.creator_id) return '';
  return `<button type="button" id="${REZENSION_BUTTON_ID}" class="breadcrumb-edit-button">${icon('star')}<span>Rezension abgeben</span></button>`;
}
