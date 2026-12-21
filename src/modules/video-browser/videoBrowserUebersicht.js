// videoBrowserUebersicht.js
// Liste im Videos-Tab (erste Darstellung vor Showcase, Ordner und Kalender): je Creator die Videos
// mit Content-Format, Fassung, Status, Freigabe und letzter Anmerkung. Hier liegen Ein- und Ausblenden,
// Rendern und die Aktionen; jede braucht einen Klick (Teilen kopiert sofort, Freigabe ohne Rückfrage mit
// "Rückgängig", ZIP ohne Dialog). Zustand am Controller (`vb`): uebEl, uebGruppen, uebZip, uebBusy.

import { resolveStreamUrl } from '../../core/media/mediaSrc.js';
import { lookupFor } from '../../core/media/player/mediaIdentity.js';
import { zipHerunterladen, zipSegment } from '../../core/media/zipDownload.js';
import { saveVideoFreigabe } from './VideoBrowserAdapter.js';
import { creatorLinkErstellen, produktionLinkErstellen, videoLinkErstellen } from './videoBrowserAblage.js';
import { downloadMeta } from './videoBrowserActions.js';
import { downloadFileName, downloadItems } from './videoBrowserDownload.js';
import { freigabeAusfuehren } from './videoBrowserFreigabe.js';
import { openVollansicht } from './videoBrowserVollansicht.js';
import { cssEscape } from './videoBrowserFormat.js';
import { AUSSTEHEND } from './videoBrowserShowcaseLogic.js';
import { fremdlinkDateien } from '../../core/ablage/ablageFremdlink.js';
import { anmerkungZiel, buildUebersicht, zipEintraege, zipFremdZeilen } from './videoBrowserUebersichtModell.js';
import { uebersichtLeisteHtml, uebersichtTabelleHtml } from './videoBrowserUebersichtRender.js';
import * as sichtung from './videoBrowserSichtungAblauf.js';

export function initUebersichtState(vb) {
  vb.uebEl = null;
  vb.uebGruppen = [];
  vb.uebZip = null;
  vb.uebBusy = new Set();
}

export const uebersichtSectionHtml = (vb) => `
  <section class="vb-ueb" data-vb-ueb aria-label="Liste"${vb.view === 'uebersicht' ? '' : ' hidden'}>
    <div data-vb-ueb-leiste></div>
    <div class="vb-ueb__scroll" data-vb-ueb-tabelle></div>
  </section>`;

export function mountUebersicht(vb) {
  vb.uebEl = vb.root.querySelector('[data-vb-ueb]');
  if (vb.view === 'uebersicht') showUebersicht(vb);
}

export function showUebersicht(vb) {
  if (!vb.uebEl) return;
  vb.uebEl.hidden = false;
  renderUebersicht(vb);
}

export function hideUebersicht(vb) {
  if (vb.uebEl) vb.uebEl.hidden = true;
}

export function destroyUebersicht(vb) {
  vb.uebZip?.abort();
  vb.uebZip = null;
}

/** Neu zeichnen; der Fokus bleibt auf dem Knopf, der ihn vorher hatte (gleiche Aktion, gleiches Video). */
export function renderUebersicht(vb) {
  if (!vb.uebEl || vb.view !== 'uebersicht') return;
  const ctx = vb._ctx();
  vb.uebGruppen = buildUebersicht(vb.tree, vb.raw?.videoExtras || new Map(), { suche: vb.suche, catalog: ctx.tagCatalog });
  const fokus = fokusSchluessel(vb.uebEl);
  vb.uebEl.querySelector('[data-vb-ueb-leiste]').innerHTML = uebersichtLeisteHtml(vb.uebGruppen, ctx);
  vb.uebEl.querySelector('[data-vb-ueb-tabelle]').innerHTML = uebersichtTabelleHtml(vb.uebGruppen, ctx, { suche: vb.suche });
  if (fokus) vb.uebEl.querySelector(`[${fokus.attr}="${cssEscape(fokus.wert)}"]`)?.focus({ preventScroll: true });
}

const FOKUS_ATTRS = ['data-vb-ueb-freigabe', 'data-vb-ueb-teilen', 'data-vb-ueb-download', 'data-vb-ueb-zip', 'data-vb-ueb-anmerkung', 'data-vb-ueb-open'];

function fokusSchluessel(root) {
  const el = document.activeElement;
  if (!el || !root.contains(el)) return null;
  const attr = FOKUS_ATTRS.find(a => el.hasAttribute(a));
  return attr ? { attr, wert: el.getAttribute(attr) } : null;
}

function zeileVon(vb, id) {
  for (const g of vb.uebGruppen) {
    const z = g.zeilen.find(x => x.id === id);
    if (z) return z;
  }
  return null;
}

/** Klicks in der Übersicht. Alles in der Section gehört ihr. */
export function onUebersichtClick(vb, e) {
  if (!vb.uebEl?.contains(e.target)) return false;
  const t = e.target;
  const hit = (sel) => t.closest(sel);
  let b;
  if ((b = hit('a[data-vb-ueb-creator]'))) {
    // Mit Modifier öffnet der Browser einen Tab
    if (e.metaKey || e.ctrlKey || e.shiftKey) return true;
    e.preventDefault();
    window.navigateTo?.(b.getAttribute('href'));
  } else if ((b = hit('[data-vb-ueb-annehmen]'))) void sichtung.annehmen(vb, b, zeileVon(vb, b.dataset.vbUebAnnehmen));
  else if ((b = hit('[data-vb-ueb-zurueck]'))) sichtung.zurueck(vb, zeileVon(vb, b.dataset.vbUebZurueck));
  else if ((b = hit('[data-vb-ueb-rueckmeldung]'))) sichtung.rueckmeldung(vb, zeileVon(vb, b.dataset.vbUebRueckmeldung));
  else if ((b = hit('[data-vb-ueb-freigabe]'))) void freigabeUmschalten(vb, b.dataset.vbUebFreigabe);
  else if ((b = hit('[data-vb-kunde-freigeben]'))) void freigabeAusfuehren(vb, b).then(() => renderUebersicht(vb));
  else if ((b = hit('[data-vb-ueb-teilen]'))) void videoLinkErstellen(vb, b, b.dataset.vbUebTeilen);
  else if ((b = hit('[data-vb-ueb-download]'))) void einzelDownload(vb, b);
  else if ((b = hit('[data-vb-ueb-zip]'))) void zipKlick(vb, b);
  else if ((b = hit('[data-vb-creatorlink]'))) void creatorLinkErstellen(vb, b);
  else if ((b = hit('[data-vb-produktionlink]'))) void produktionLinkErstellen(vb, b);
  else if ((b = hit('[data-vb-ueb-anmerkung]'))) oeffnen(vb, b.dataset.vbUebAnmerkung, { anmerkung: true });
  else if ((b = hit('[data-vb-ueb-open]'))) oeffnen(vb, b.dataset.vbUebOpen);
  return true;
}

/* ---- Vollansicht ---- */

const eintragVon = (z) => ({ koop: z.koop, row: z.row, item: z.datei || { id: `${AUSSTEHEND}:${z.id}`, type: AUSSTEHEND } });

/** Vollansicht auf dem Video bzw. auf der Datei der letzten Anmerkung; Pfeile blättern durch alle Videos der Übersicht. */
function oeffnen(vb, id, { anmerkung = false } = {}) {
  const z = zeileVon(vb, id);
  if (!z) return;
  const list = vb.uebGruppen.flatMap(g => g.zeilen).map(eintragVon);
  const ziel = anmerkung ? anmerkungZiel(z.row, z.anmerkung) : null;
  const sel = ziel?.itemId
    ? { kooperationId: z.koop.id, videoId: z.id, ...ziel }
    : null;
  openVollansicht(vb, {
    quelle: 'uebersicht',
    list,
    index: sel ? null : list.findIndex(e => e.row.id === id),
    sel,
    onClose: ({ dirty }) => { if (dirty) renderUebersicht(vb); }
  });
}

/* ---- Freigabe (Team) ---- */

function setzeFreigabe(vb, id, wert) {
  const extras = vb.raw.videoExtras || (vb.raw.videoExtras = new Map());
  extras.set(id, { ...(extras.get(id) || { id }), freigabe: wert });
}

/** Ein Klick, sofort sichtbar; statt einer Rückfrage bietet der Toast "Rückgängig". */
export async function freigabeUmschalten(vb, id, { ziel = null, undo = false } = {}) {
  if (!vb.team || !id || vb.uebBusy.has(id)) return;
  const vorher = !!vb.raw?.videoExtras?.get(id)?.freigabe;
  const neu = ziel ?? !vorher;
  if (neu === vorher) return;
  vb.uebBusy.add(id);
  setzeFreigabe(vb, id, neu);
  renderUebersicht(vb);
  try {
    await saveVideoFreigabe(id, neu);
  } catch (err) {
    console.error('VideoBrowser: Freigabe konnte nicht gespeichert werden', err);
    if (vb.destroyed) return;
    setzeFreigabe(vb, id, vorher);
    renderUebersicht(vb);
    vb.toast('error', 'Freigabe konnte nicht gespeichert werden.');
    return;
  } finally {
    vb.uebBusy.delete(id);
  }
  if (vb.destroyed || undo) return;
  vb.toast('success', neu ? 'Als freigegeben markiert.' : 'Freigabe zurückgenommen.', {
    action: { label: 'Rückgängig', onClick: () => { void freigabeUmschalten(vb, id, { ziel: vorher, undo: true }); } }
  });
}

/* ---- Downloads ---- */

async function einzelDownload(vb, button) {
  const z = zeileVon(vb, button.dataset.vbUebDownload);
  if (!z?.datei || button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  try {
    await downloadItems([{ item: z.datei, row: z.row }], downloadMeta(vb, z.koop));
  } finally {
    button.removeAttribute('aria-busy');
  }
}

const videoOrdner = (row) => zipSegment(`Video_${row.number}${row.title ? `_${row.title}` : ''}`, `Video_${row.number}`);

/** Dateien eines Umfangs ('alle' oder Creator-Gruppe) mit Pfad im ZIP: [Creator/]Video_N_Titel/Datei. */
export function zipDateien(vb, gruppen, { mitCreator }) {
  return zipEintraege(gruppen.flatMap(g => g.zeilen)).map((e) => {
    const meta = downloadMeta(vb, e.koop);
    const teile = [mitCreator ? zipSegment(e.koop.name, 'Creator') : null, videoOrdner(e.row), zipSegment(downloadFileName(e, meta))];
    return {
      pfad: teile.filter(Boolean).join('/'),
      holeUrl: () => resolveStreamUrl(lookupFor(e.item.asset, e.item.type)),
      groesse: e.item.asset.file_size || 0,
      lastModified: e.item.asset.created_at ? new Date(e.item.asset.created_at) : undefined
    };
  });
}

const istGast = () => !!(window.isGast?.() || window.guestShare);

/**
 * Dateien hinter hinterlegten SharePoint-Links (Videos ohne eigene Datei). Der Server liefert sie samt
 * frischer Download-URL; nicht erreichbare Links zählen als `fehlgeschlagen`.
 */
export async function fremdZipDateien(zeilen, { mitCreator }) {
  if (!zeilen.length || istGast()) return { dateien: [], fehlgeschlagen: 0 };
  const res = await Promise.allSettled(zeilen.map(z => fremdlinkDateien(z.id)));
  let fehlgeschlagen = 0;
  const dateien = res.flatMap((r, i) => {
    if (r.status !== 'fulfilled' || !r.value.length) {
      if (r.status !== 'fulfilled') console.warn('VideoBrowser: SharePoint-Link fürs ZIP nicht lesbar', r.reason);
      fehlgeschlagen++;
      return [];
    }
    const z = zeilen[i];
    return r.value.map(d => ({
      pfad: [mitCreator ? zipSegment(z.koop.name, 'Creator') : null, videoOrdner(z.row), zipSegment(d.name)].filter(Boolean).join('/'),
      holeUrl: async () => d.url,
      groesse: d.groesse || 0,
      lastModified: d.geaendert ? new Date(d.geaendert) : undefined
    }));
  });
  return { dateien, fehlgeschlagen };
}

function zipLabel(button, text) {
  const span = button.querySelector('span');
  if (span) span.textContent = text;
}

/** Ein Klick startet, ein zweiter Klick auf denselben Knopf bricht ab. Der Fortschritt steht im Knopf. */
async function zipKlick(vb, button) {
  if (vb.uebZip) {
    if (button.getAttribute('aria-busy') === 'true') vb.uebZip.abort();
    else vb.toast('info', 'Es läuft schon ein ZIP-Download.');
    return;
  }
  const id = button.dataset.vbUebZip;
  const alle = id === 'alle';
  const gruppen = alle ? vb.uebGruppen : vb.uebGruppen.filter(g => g.id === id);
  const eigene = zipDateien(vb, gruppen, { mitCreator: alle });
  const fremdZeilen = zipFremdZeilen(gruppen.flatMap(g => g.zeilen));
  if (!eigene.length && !fremdZeilen.length) {
    vb.toast('warning', 'Keine Dateien zum Herunterladen.');
    return;
  }
  const kampagne = downloadMeta(vb, null).kampagne;
  const name = `${zipSegment([kampagne, alle ? (vb.detail.lineTitle || 'Alle Creator') : gruppen[0]?.name].filter(Boolean).join('_'), 'Videos')}.zip`;
  const text = button.querySelector('span')?.textContent || 'ZIP';
  const titel = button.title;
  const ctrl = new AbortController();
  vb.uebZip = ctrl;
  button.setAttribute('aria-busy', 'true');
  button.title = 'Klicken zum Abbrechen';
  zipLabel(button, `0/${eigene.length + fremdZeilen.length}`);
  try {
    const fremd = await fremdZipDateien(fremdZeilen, { mitCreator: alle });
    const dateien = eigene.concat(fremd.dateien);
    if (ctrl.signal.aborted || vb.destroyed) {
      if (!vb.destroyed) vb.toast('info', 'ZIP-Download abgebrochen.');
      return;
    }
    if (!dateien.length) {
      vb.toast('error', 'Die hinterlegten SharePoint-Links konnten nicht gelesen werden.');
      return;
    }
    const res = await zipHerunterladen(dateien, name, {
      signal: ctrl.signal,
      onFortschritt: (fertig, gesamt) => zipLabel(button, `${fertig}/${gesamt}`)
    });
    if (vb.destroyed) return;
    if (res.abgebrochen) vb.toast('info', 'ZIP-Download abgebrochen.');
    else if (!res.anzahl) vb.toast('error', 'Keine Datei konnte geladen werden.');
    else if (res.fehler.length || fremd.fehlgeschlagen) {
      const teile = [`ZIP mit ${res.anzahl} von ${dateien.length} Dateien`];
      if (res.fehler.length) teile.push(`${res.fehler.length} fehlgeschlagen`);
      if (fremd.fehlgeschlagen) teile.push(`${fremd.fehlgeschlagen} SharePoint-${fremd.fehlgeschlagen === 1 ? 'Link' : 'Links'} nicht lesbar`);
      vb.toast('warning', teile.join(' · '));
    } else vb.toast('success', `ZIP mit ${res.anzahl} ${res.anzahl === 1 ? 'Datei' : 'Dateien'} heruntergeladen.`);
  } catch (err) {
    console.error('VideoBrowser: ZIP fehlgeschlagen', err);
    if (!vb.destroyed) vb.toast('error', 'ZIP konnte nicht erstellt werden.');
  } finally {
    if (vb.uebZip === ctrl) vb.uebZip = null;
    button.removeAttribute('aria-busy');
    button.title = titel;
    zipLabel(button, text);
  }
}
