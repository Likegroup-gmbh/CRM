// LinkVideoideeDrawer.js
// Drawer "Videoidee verknüpfen" aus der Konzept-Spalte der Kooperationstabelle: eine Videoidee
// aus den Konzepten der Kampagne (bzw. Produktion und Linie) an das Content-Stück hängen.
// Vorschläge bleiben außen vor, sie sind noch keine Videoidee des Konzepts.

import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { scopeKoopsByLinie as scopeMitAltbestand } from '../produktion/ProduktionService.js';

const DRAWER_ID = 'link-videoidee-drawer';
const IDEE_SELECT = 'id, beschreibung, strategie_id, sortierung, skript_freigabe, nicht_umsetzen, strategie:strategie_id(id, name), produkt:produkt_id(id, name)';

export async function ladeVideoideen({ kampagneId, produktionId = null, briefingId = null }) {
  let query = window.supabase.from('strategie').select('id').order('created_at', { ascending: true });
  if (produktionId) query = query.eq('produktion_id', produktionId);
  else query = query.eq('kampagne_id', kampagneId);
  query = scopeMitAltbestand(query, briefingId);
  const { data: konzepte, error } = await query;
  if (error) throw error;
  const ids = (konzepte || []).map(k => k.id);
  if (!ids.length) return [];
  const { data, error: itemsError } = await window.supabase
    .from('strategie_items')
    .select(IDEE_SELECT)
    .in('strategie_id', ids)
    .or('ist_vorschlag.is.null,ist_vorschlag.eq.false')
    .order('sortierung', { ascending: true });
  if (itemsError) throw itemsError;
  return (data || []).filter(i => !i.nicht_umsetzen);
}

export function videoideeLabel(idee) {
  const text = String(idee?.beschreibung || '').trim() || 'Videoidee ohne Beschreibung';
  return text.length > 90 ? `${text.slice(0, 87)}…` : text;
}

/**
 * @param {{ video: object, kampagneId: string, produktionId?: string|null, briefingId?: string|null,
 *           onDone?: (idee: object) => void }} opts
 */
export async function openLinkVideoideeDrawer(opts) {
  entferne();
  const overlay = document.createElement('div');
  overlay.className = 'drawer-overlay';
  overlay.id = `${DRAWER_ID}-overlay`;
  const panel = document.createElement('div');
  panel.setAttribute('role', 'dialog');
  panel.className = 'drawer-panel link-videoidee-drawer';
  panel.id = DRAWER_ID;
  panel.innerHTML = `
    <div class="drawer-header">
      <div>
        <span class="drawer-title">Videoidee verknüpfen</span>
        <p class="drawer-subtitle">Videoidee aus den Konzepten dieser Kampagne wählen</p>
      </div>
      <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
    </div>
    <div class="drawer-body" data-body><div class="drawer-loading-state">Lade Videoideen …</div></div>`;
  overlay.addEventListener('click', schliesse);
  panel.querySelector('.drawer-close-btn').addEventListener('click', schliesse);
  document.body.append(overlay, panel);
  requestAnimationFrame(() => panel.classList.add('show'));

  try {
    const ideen = await ladeVideoideen(opts);
    if (!document.getElementById(DRAWER_ID)) return;
    renderListe(panel, ideen, opts);
  } catch (error) {
    console.error('Videoideen nicht geladen:', error);
    panel.querySelector('[data-body]').innerHTML = '<p class="hint">Videoideen konnten nicht geladen werden.</p>';
  }
}

function renderListe(panel, ideen, opts) {
  const body = panel.querySelector('[data-body]');
  if (!ideen.length) {
    body.innerHTML = `<div class="add-to-video-empty"><p>Keine Videoidee in den Konzepten.</p>
      <p class="hint">Videoideen entstehen im Tab Konzepte.</p></div>`;
    return;
  }
  const aktuell = opts.video?.strategie_item_id || opts.video?.strategie_item?.id || null;
  body.innerHTML = `<div class="videoidee-liste">${ideen.map(idee => `
    <button type="button" class="videoidee-liste__item${idee.id === aktuell ? ' is-aktiv' : ''}" data-idee-id="${esc(idee.id)}">
      <span class="videoidee-liste__text">${esc(videoideeLabel(idee))}</span>
      <span class="videoidee-liste__meta">
        ${idee.strategie?.name ? `<span>${esc(idee.strategie.name)}</span>` : ''}
        ${idee.produkt?.name ? `<span>${esc(idee.produkt.name)}</span>` : ''}
        ${idee.skript_freigabe ? `<span class="videoidee-liste__frei">${icon('check', { size: 12 })} Konzept freigegeben</span>` : ''}
      </span>
    </button>`).join('')}</div>`;
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-idee-id]');
    if (btn) void verknuepfe(ideen.find(i => i.id === btn.dataset.ideeId), opts, btn);
  });
}

async function verknuepfe(idee, opts, btn) {
  if (!idee || btn.disabled) return;
  btn.disabled = true;
  const { error } = await window.supabase
    .from('kooperation_videos')
    .update({ strategie_item_id: idee.id })
    .eq('id', opts.video.id);
  if (error) {
    console.error('Videoidee nicht verknüpft:', error);
    window.toastSystem?.show('Videoidee konnte nicht verknüpft werden', 'error');
    btn.disabled = false;
    return;
  }
  window.toastSystem?.show('Videoidee verknüpft', 'success');
  schliesse();
  opts.onDone?.(idee);
}

function schliesse() {
  const panel = document.getElementById(DRAWER_ID);
  if (!panel) return entferne();
  panel.classList.remove('show');
  setTimeout(entferne, DRAWER_EXIT_MS);
}

function entferne() {
  document.getElementById(`${DRAWER_ID}-overlay`)?.remove();
  document.getElementById(DRAWER_ID)?.remove();
}
