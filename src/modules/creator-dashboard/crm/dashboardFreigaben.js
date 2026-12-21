// dashboardFreigaben.js
// Welche Kooperationen einer Kampagne im Creator-Dashboard freigeschaltet sind (ADR 0105).
// Das Aktionsmenü der Kooperationstabelle liest synchron aus diesem Cache; geladen wird er
// nach dem ersten Render (VideoTableDataLoader._loadDeferred), nur für interne Nutzer.
// Schon gerenderte Menüeinträge werden danach auf den geladenen Stand gebracht.

import { icon } from '../../../core/icons/IconSystem.js';

const _freigaben = new Map();
const BLOCK = 200;

export function istFreigeschaltet(kampagneId, kooperationId) {
  return _freigaben.get(kampagneId)?.has(kooperationId) ?? false;
}

/** Menüeintrag "Im Creator-Dashboard freischalten" bzw. "… sperren" für eine Kooperation. */
export function dashboardMenuItem(kampagneId, kooperationId) {
  const frei = istFreigeschaltet(kampagneId, kooperationId);
  const attrs = `data-id="${kooperationId}" data-kampagne-id="${kampagneId || ''}"`;
  return frei
    ? `<a href="#" class="action-item" data-action="dashboard-sperren" ${attrs}>
        ${icon('lock-closed', { className: 'w-4 h-4' })}
        Im Creator-Dashboard sperren
      </a>`
    : `<a href="#" class="action-item" data-action="dashboard-freischalten" ${attrs}>
        ${icon('lock-open', { className: 'w-4 h-4' })}
        Im Creator-Dashboard freischalten
      </a>`;
}

function aktualisiereMenues(kampagneId) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('[data-action^="dashboard-"][data-kampagne-id]').forEach((el) => {
    if (el.dataset.kampagneId !== String(kampagneId)) return;
    const vorlage = document.createElement('template');
    vorlage.innerHTML = dashboardMenuItem(kampagneId, el.dataset.id).trim();
    el.replaceWith(vorlage.content.firstChild);
  });
}

export function merkeFreigabe(kampagneId, kooperationId, freigeschaltet) {
  if (!kampagneId || !kooperationId) return;
  if (!_freigaben.has(kampagneId)) _freigaben.set(kampagneId, new Set());
  const set = _freigaben.get(kampagneId);
  if (freigeschaltet) set.add(kooperationId);
  else set.delete(kooperationId);
  aktualisiereMenues(kampagneId);
}

export async function ladeDashboardFreigaben(kampagneId, kooperationIds = []) {
  if (!kampagneId || !window.supabase) return;
  const set = new Set();
  for (let i = 0; i < kooperationIds.length; i += BLOCK) {
    const { data, error } = await window.supabase
      .from('dashboard_kooperation')
      .select('kooperation_id')
      .in('kooperation_id', kooperationIds.slice(i, i + BLOCK))
      .is('gesperrt_am', null);
    if (error) throw error;
    for (const zeile of data || []) set.add(zeile.kooperation_id);
  }
  _freigaben.set(kampagneId, set);
  aktualisiereMenues(kampagneId);
}
