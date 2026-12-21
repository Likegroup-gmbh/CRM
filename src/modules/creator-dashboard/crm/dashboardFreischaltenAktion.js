// dashboardFreischaltenAktion.js
// Aktionsmenü der Kooperation: "Im Creator-Dashboard freischalten" / "… sperren" (ADR 0105).

import { dashboardAufruf } from '../dashboardApi.js';
import { merkeFreigabe } from './dashboardFreigaben.js';

async function kooperationsTitel(kooperationId) {
  const { data } = await window.supabase
    .from('kooperationen')
    .select('name, briefing:briefing_id(aktivierung_name)')
    .eq('id', kooperationId)
    .maybeSingle();
  return data?.briefing?.aktivierung_name || data?.name || 'diese Kooperation';
}

async function bestaetigen(titel) {
  const frage = {
    title: 'Im Creator-Dashboard sperren',
    message: `„${titel}“ verschwindet aus dem Creator-Dashboard. Der Zugang selbst bleibt bestehen, andere freigeschaltete Kooperationen bleiben sichtbar.`,
    confirmText: 'Sperren',
    cancelText: 'Abbrechen',
    danger: true
  };
  if (window.confirmationModal) return (await window.confirmationModal.open(frage))?.confirmed === true;
  return confirm(frage.message);
}

/** Rückfrage, sperren, Meldung. true, wenn gesperrt wurde. */
export async function sperreKooperation(kooperationId, titel) {
  if (!(await bestaetigen(titel))) return false;
  const antwort = await dashboardAufruf('sperren', { kooperationId });
  if (!antwort.ok) {
    window.toastSystem?.show?.(antwort.fehler, 'error');
    return false;
  }
  window.toastSystem?.show?.('Im Creator-Dashboard gesperrt.', 'success');
  return true;
}

/**
 * @param {'dashboard-freischalten'|'dashboard-sperren'} action
 * @param {HTMLElement} item - Menüeintrag mit data-id (Kooperation) und data-kampagne-id
 */
export async function handleDashboardAktion(action, item) {
  const kooperationId = item?.dataset?.id;
  const kampagneId = item?.dataset?.kampagneId;
  if (!kooperationId) return;
  const titel = await kooperationsTitel(kooperationId);

  if (action === 'dashboard-sperren') {
    if (await sperreKooperation(kooperationId, titel)) merkeFreigabe(kampagneId, kooperationId, false);
    return;
  }

  const { oeffneFreischaltenDialog } = await import('./dashboardFreischaltenDialog.js');
  await oeffneFreischaltenDialog(kooperationId, {
    titel,
    onFreigeschaltet: () => merkeFreigabe(kampagneId, kooperationId, true)
  });
}
