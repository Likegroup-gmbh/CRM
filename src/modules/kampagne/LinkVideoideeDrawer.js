// LinkVideoideeDrawer.js
// Drawer "Videoidee verknüpfen" aus der Konzept-Spalte der Kooperationstabelle: eine Videoidee
// aus den Konzepten der Kampagne (bzw. Produktion und Linie) an das Content-Stück hängen.
// Vorschläge bleiben außen vor, sie sind noch keine Videoidee des Konzepts.
// Offene Konzepte lassen sich direkt aus der Tabelle für das Skript freigeben.

import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { scopeKoopsByLinie as scopeMitAltbestand } from '../produktion/ProduktionService.js';
import { setSkriptFreigabe } from '../strategie/service/strategieFreigabe.js';
import { drawerLinkKlick } from '../../core/ui/drawerTabelle.js';
import { DRAWER_ID, geruestHtml, hinweisZeile, ideeText, zeilenHtml } from './linkVideoideeRender.js';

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

function sichtbar(zustand) {
  const term = zustand.suchbegriff.trim().toLowerCase();
  if (!term) return zustand.ideen;
  return zustand.ideen.filter(i => (
    `${ideeText(i)} ${i.produkt?.name || ''} ${i.strategie?.name || ''}`.toLowerCase().includes(term)
  ));
}

function ideenText(n) {
  return n === 1 ? '1 Videoidee' : `${n} Videoideen`;
}

function renderTabelle(panel, zustand) {
  const liste = panel.querySelector('[data-liste]');
  const treffer = sichtbar(zustand);
  if (zustand.fehler) liste.innerHTML = hinweisZeile('Videoideen konnten nicht geladen werden.');
  else if (!zustand.ideen.length) liste.innerHTML = hinweisZeile('Keine Videoidee in den Konzepten. Videoideen entstehen im Tab Konzepte.');
  else if (!treffer.length) liste.innerHTML = hinweisZeile('Kein Treffer.');
  else liste.innerHTML = zeilenHtml(treffer, zustand);
  panel.querySelector('[data-zaehler]').textContent = zustand.fehler ? '' : ideenText(treffer.length);
  aktualisiereFooter(panel, zustand);
}

function aktualisiereFooter(panel, zustand) {
  const { gewaehlt, aktuell } = zustand;
  panel.querySelector('[data-status]').textContent = !gewaehlt
    ? 'Nichts ausgewählt'
    : gewaehlt === aktuell ? 'Bereits verknüpft' : '1 Videoidee gewählt';
  panel.querySelector('[data-action="verknuepfen"]').disabled = !gewaehlt || gewaehlt === aktuell || zustand.speichert;
}

function waehle(panel, zustand, ideeId) {
  zustand.gewaehlt = zustand.gewaehlt === ideeId ? null : ideeId;
  panel.querySelectorAll('[data-liste] tr[data-idee-id]').forEach((zeile) => {
    const an = zeile.dataset.ideeId === zustand.gewaehlt;
    zeile.classList.toggle('is-gewaehlt', an);
    zeile.querySelector('[data-idee-wahl]').checked = an;
  });
  aktualisiereFooter(panel, zustand);
}

async function freigeben(panel, zustand, ideeId, opts) {
  const idee = zustand.ideen.find(i => i.id === ideeId);
  if (!idee || zustand.laufend.has(ideeId)) return;
  zustand.laufend.add(ideeId);
  renderTabelle(panel, zustand);
  try {
    const produkt = await setSkriptFreigabe(ideeId, true);
    idee.skript_freigabe = true;
    if (produkt) idee.produkt = { id: produkt.id, name: produkt.name };
    opts.onFreigabe?.(idee);
  } catch (error) {
    console.error('Konzept-Freigabe nicht gespeichert:', error);
    window.toastSystem?.show(error.message || 'Konzept-Freigabe konnte nicht gespeichert werden', 'error');
  } finally {
    zustand.laufend.delete(ideeId);
    if (document.getElementById(DRAWER_ID)) renderTabelle(panel, zustand);
  }
}

async function verknuepfe(panel, zustand, opts) {
  const idee = zustand.ideen.find(i => i.id === zustand.gewaehlt);
  if (!idee || zustand.speichert) return;
  const btn = panel.querySelector('[data-action="verknuepfen"]');
  zustand.speichert = true;
  btn.classList.add('is-loading');
  aktualisiereFooter(panel, zustand);
  const { error } = await window.supabase
    .from('kooperation_videos')
    .update({ strategie_item_id: idee.id })
    .eq('id', opts.video.id);
  if (error) {
    console.error('Videoidee nicht verknüpft:', error);
    window.toastSystem?.show('Videoidee konnte nicht verknüpft werden', 'error');
    zustand.speichert = false;
    btn.classList.remove('is-loading');
    aktualisiereFooter(panel, zustand);
    return;
  }
  window.toastSystem?.show('Videoidee verknüpft', 'success');
  schliesse();
  opts.onDone?.(idee);
}

function binde(panel, zustand, opts) {
  const suche = panel.querySelector('[data-suche]');
  suche.addEventListener('input', () => {
    zustand.suchbegriff = suche.value;
    renderTabelle(panel, zustand);
  });
  panel.querySelector('[data-liste]').addEventListener('click', (e) => {
    if (drawerLinkKlick(e, schliesse)) return;
    const freigabe = e.target.closest('[data-freigeben]');
    if (freigabe) {
      void freigeben(panel, zustand, freigabe.dataset.freigeben, opts);
      return;
    }
    const zeile = e.target.closest('tr[data-idee-id]');
    if (zeile) waehle(panel, zustand, zeile.dataset.ideeId);
  });
  panel.querySelector('[data-action="verknuepfen"]').addEventListener('click', () => void verknuepfe(panel, zustand, opts));
  panel.querySelector('[data-action="close"]').addEventListener('click', schliesse);
  panel.querySelector('.drawer-close-btn').addEventListener('click', schliesse);
}

/**
 * @param {{ video: object, kampagneId: string, produktionId?: string|null, briefingId?: string|null,
 *           kannFreigeben?: boolean, onDone?: (idee: object) => void,
 *           onFreigabe?: (idee: object) => void }} opts
 */
export async function openLinkVideoideeDrawer(opts) {
  entferne();
  const aktuell = opts.video?.strategie_item_id || opts.video?.strategie_item?.id || null;
  const zustand = {
    ideen: [], suchbegriff: '', fehler: false, speichert: false,
    aktuell, gewaehlt: aktuell, kannFreigeben: opts.kannFreigeben === true, laufend: new Set()
  };

  const overlay = document.createElement('div');
  overlay.className = 'drawer-overlay';
  overlay.id = `${DRAWER_ID}-overlay`;
  const panel = document.createElement('div');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', `${DRAWER_ID}-titel`);
  panel.className = 'drawer-panel drawer-panel--tabelle link-videoidee-drawer';
  panel.id = DRAWER_ID;
  panel.innerHTML = geruestHtml();
  overlay.addEventListener('click', schliesse);
  binde(panel, zustand, opts);
  document.body.append(overlay, panel);
  requestAnimationFrame(() => panel.classList.add('show'));

  try {
    zustand.ideen = await ladeVideoideen(opts);
  } catch (error) {
    console.error('Videoideen nicht geladen:', error);
    zustand.fehler = true;
  }
  if (!document.getElementById(DRAWER_ID)) return;
  if (zustand.gewaehlt && !zustand.ideen.some(i => i.id === zustand.gewaehlt)) zustand.gewaehlt = null;
  renderTabelle(panel, zustand);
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
