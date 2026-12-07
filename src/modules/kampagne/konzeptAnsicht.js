// konzeptAnsicht.js
// Ansicht des Konzepte-Tabs: das Konzept-Worksheet oder die Creator-Ideen (nur Staff).
// Der Switch steht rechts in der Tab-Zeile, auch schon als Gerüst vor dem Laden.

import { istStaff } from '../einladung/EinreichungInbox.js';
import { ViewModeToggle } from '../../core/components/ViewModeToggle.js';

export const ANSICHT_KONZEPT = 'konzept';
export const ANSICHT_IDEEN = 'ideen';

/** Aktive Ansicht: „Creator-Ideen“ gibt es nur für Staff, sonst immer das Konzept. */
export function aktuelleAnsicht(detail) {
  return detail?._konzeptAnsicht === ANSICHT_IDEEN && istStaff() ? ANSICHT_IDEEN : ANSICHT_KONZEPT;
}

/** Switch „Konzept | Creator-Ideen“ (gleiche Optik wie Liste/Grid-Switch). */
export function renderKonzeptAnsichtSwitch(detail) {
  if (!istStaff()) return '';
  const ideen = aktuelleAnsicht(detail) === ANSICHT_IDEEN;
  return ViewModeToggle.render([
    { buttonId: 'btn-konzept-ansicht-konzept', label: 'Konzept', title: 'Videoideen des Konzepts', active: !ideen },
    {
      buttonId: 'btn-konzept-ansicht-ideen',
      label: 'Creator-Ideen <span class="tab-count" data-ideen-zaehler style="display:none"></span>',
      title: 'Von Creatorn eingereichte Ideen',
      active: ideen
    }
  ]);
}
