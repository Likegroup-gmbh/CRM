// videoTableFreigabeZelle.js
// Spalte "Finale Content-Freigabe" (ADR 0091): Schalter je Content-Stück. An legt die Finale
// Version aus der aktuellen Feedbackschleife an, aus nimmt das Team die Freigabe zurück.
// Darunter die Formate der vorhandenen Finalen Versionen.

import { escapeHtml } from '../../core/format.js';
import { renderTabellenSchalter } from './videoTableSchalter.js';

export function freigabeRecht(video) {
  const ps = window.permissionSystem;
  if (!ps || ps.isInvestor) return { darf: false, grund: '' };
  if (ps.isKunde) {
    return video?.freigabe
      ? { darf: false, grund: 'Zurücknehmen kann nur das Team' }
      : { darf: true, grund: '' };
  }
  return { darf: ps.canEdit?.('kooperation') ?? false, grund: '' };
}

function finaleFormate(video) {
  const namen = [...new Set((video.finalAssets || []).map(a => a.variant_name).filter(Boolean))];
  return namen.length ? `<span class="freigabe-zelle__formate">${namen.map(escapeHtml).join(' · ')}</span>` : '';
}

/** Nach dem Nachladen der Finalen Versionen die Formate unter den Schaltern auffrischen. */
export function patchFreigabeZellen(container, t) {
  if (!container) return;
  container.querySelectorAll('td[data-col-id="col-freigabe"] .video-field-wrapper[data-video-id]').forEach((el) => {
    const koopId = el.closest('tr[data-kooperation-id]')?.dataset.kooperationId;
    const video = (t.videos?.[koopId] || []).find(v => v.id === el.dataset.videoId);
    if (video) el.innerHTML = renderFreigabeZelle({ t, koop: { id: koopId } }, video);
  });
}

export function renderFreigabeZelle(ctx, video) {
  const { darf, grund } = freigabeRecht(video);
  const schalter = renderTabellenSchalter({
    attrs: `data-action="finale-freigabe" data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(ctx.koop.id)}"`,
    an: !!video.freigabe,
    gesperrt: !darf,
    titel: grund,
    label: video.freigabe ? 'Freigegeben' : 'Offen'
  });
  return `<div class="freigabe-zelle">${schalter}${finaleFormate(video)}</div>`;
}
