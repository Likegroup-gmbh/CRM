// videoTableSharePointLinkAktion.js
// SharePoint-Link je Video in der Content-Zelle des Kooperations-Tabs (nur Team). Mitarbeiter laden selbst
// nach SharePoint hoch und brauchen den Link beim Kunden. Alles mit einem Klick, ohne Dialog:
// - Klick auf das Link-Icon übernimmt einen SharePoint-Link aus der Zwischenablage sofort.
// - Zeile anklicken und Strg/Cmd+V speichert ebenfalls direkt.
// - Nur wenn die Zwischenablage nichts Passendes hat, erscheint ein Eingabefeld (Einfügen speichert).
// - Mit Link kopiert ein Klick den Kunden-Leselink; Speichern und Entfernen bieten "Rückgängig".

import { istSharePointUrl } from '../../core/ablage/dokumentAblage.js';
import { ablagePost } from '../../core/ablage/ablageApi.js';
import { fremdlinkEntfernen, fremdlinkHinterlegen } from '../../core/ablage/ablageFremdlink.js';
import { kopieren, kopierenImKlick } from '../../core/ablage/linkKopieren.js';
import { renderContentCell } from './videoTableMediaCells.js';

// So lange gilt ein Klick in eine Zeile als Ziel für Strg+V
const ZIEL_MS = 120000;

const FEHLER = {
  link_unbekannt: 'Link nicht gefunden oder nicht in unserem SharePoint.',
  fremder_tenant: 'Der Link gehört nicht zu unserem SharePoint.',
  link_ungueltig: 'Das ist kein SharePoint-Link.',
  nicht_sharepoint: 'SharePoint ist nicht eingerichtet.'
};

const toast = (text, typ, opts) => window.toastSystem?.show(text, typ, undefined, opts);

function finde(t, videoId) {
  for (const koop of t.kooperationen || []) {
    const video = (t.videos?.[koop.id] || []).find(v => v.id === videoId);
    if (video) return { koop, video };
  }
  return null;
}

function zelleNeu(t, videoId) {
  const f = finde(t, videoId);
  if (!f) return;
  const cell = document.querySelector(`.kooperation-video-grid .col-link-content .video-field-wrapper[data-video-id="${videoId}"]`);
  if (cell) cell.innerHTML = renderContentCell(f.koop, f.video);
}

function setze(t, videoId, werte) {
  const f = finde(t, videoId);
  if (!f) return;
  Object.assign(f.video, werte);
  if ('sharepoint_link' in werte) t.store?.updateVideo?.(videoId, { sharepoint_link: werte.sharepoint_link });
  zelleNeu(t, videoId);
}

/** Link serverseitig prüfen und speichern; `undo` unterdrückt den zweiten "Rückgängig"-Toast. */
export async function linkSpeichern(t, videoId, url, { undo = false } = {}) {
  const f = finde(t, videoId);
  if (!f || f.video._spBusy) return;
  setze(t, videoId, { _spBusy: true });
  try {
    const r = await fremdlinkHinterlegen(videoId, url);
    setze(t, videoId, { _spBusy: false, sharepoint_link: r.sharepoint_link });
    if (undo) return;
    const was = r.ordner ? 'Ordner' : 'Datei';
    toast(`SharePoint-${was} hinterlegt${r.name ? `: ${r.name}` : ''}`, 'success', {
      action: {
        label: 'Rückgängig',
        onClick: () => { void (r.vorher ? linkSpeichern(t, videoId, r.vorher, { undo: true }) : linkEntfernen(t, videoId, { undo: true })); }
      }
    });
  } catch (err) {
    console.error('SharePoint-Link nicht gespeichert', err);
    setze(t, videoId, { _spBusy: false });
    toast(FEHLER[err.code] || 'SharePoint-Link konnte nicht gespeichert werden.', 'error');
  }
}

export async function linkEntfernen(t, videoId, { undo = false } = {}) {
  const f = finde(t, videoId);
  if (!f || f.video._spBusy) return;
  setze(t, videoId, { _spBusy: true });
  try {
    const r = await fremdlinkEntfernen(videoId);
    setze(t, videoId, { _spBusy: false, sharepoint_link: null });
    if (undo || !r.vorher) return;
    toast('SharePoint-Link entfernt', 'success', {
      action: { label: 'Rückgängig', onClick: () => { void linkSpeichern(t, videoId, r.vorher, { undo: true }); } }
    });
  } catch (err) {
    console.error('SharePoint-Link nicht entfernt', err);
    setze(t, videoId, { _spBusy: false });
    toast('SharePoint-Link konnte nicht entfernt werden.', 'error');
  }
}

/** Kunden-Leselink auf das Video (Final, sonst Fassung, sonst der hinterlegte Link) kopieren. */
async function kundenLinkKopieren(button, videoId) {
  if (button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  const anfrage = ablagePost('ablage-freigabe', { aktion: 'erstellen', video_id: videoId });
  const imKlick = kopierenImKlick(anfrage);
  try {
    const { url, laeuft_ab_at: ablauf } = await anfrage;
    if (!url) throw new Error('Kein Link erhalten');
    const kopiert = await kopieren(url, imKlick);
    const bis = ablauf ? new Date(ablauf).toLocaleDateString('de-DE') : '';
    toast(`Kunden-Link ${kopiert ? 'kopiert' : 'erstellt'}${bis ? ` – gültig bis ${bis}` : ''}`, 'success');
  } catch (err) {
    console.error('Kunden-Link fehlgeschlagen', err);
    toast(err.code === 'links_gesperrt'
      ? 'SharePoint erlaubt gerade keine Links ohne Anmeldung.'
      : 'Kunden-Link konnte nicht erstellt werden.', 'error');
  } finally {
    button.removeAttribute('aria-busy');
  }
}

/** Fallback ohne passende Zwischenablage: Feld an Stelle des Knopfs, Einfügen oder Enter speichert. */
function eingabeZeigen(t, button, videoId) {
  const input = document.createElement('input');
  input.type = 'url';
  input.className = 'sp-link-input';
  input.placeholder = 'SharePoint-Link einfügen';
  input.setAttribute('aria-label', 'SharePoint-Link einfügen');
  button.replaceWith(input);
  input.focus();
  let fertig = false;
  const abschliessen = (url) => {
    if (fertig) return;
    fertig = true;
    if (url && istSharePointUrl(url)) void linkSpeichern(t, videoId, url);
    else {
      if (url) toast(FEHLER.link_ungueltig, 'warning');
      zelleNeu(t, videoId);
    }
  };
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain')?.trim();
    if (!text) return;
    e.preventDefault();
    abschliessen(text);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); abschliessen(input.value.trim()); }
    else if (e.key === 'Escape') { e.preventDefault(); abschliessen(''); }
  });
  input.addEventListener('blur', () => abschliessen(input.value.trim()));
}

async function ausZwischenablage(t, button, videoId) {
  let text = '';
  try {
    text = (await navigator.clipboard?.readText?.())?.trim() || '';
  } catch {
    // Leserecht verweigert: Eingabefeld
  }
  if (istSharePointUrl(text)) return linkSpeichern(t, videoId, text);
  if (button.isConnected) eingabeZeigen(t, button, videoId);
}

const istEingabe = (el) => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');

/** Klicks, Zeilen-Ziel und Strg+V für die Tabelle binden (bei jedem Render, über das Signal getrennt). */
export function bindSharePointLink(t, container, signal) {
  container.addEventListener('click', (e) => {
    const b = e.target.closest('[data-action^="sp-link-"]');
    if (!b) return;
    e.preventDefault();
    const id = b.dataset.videoId;
    if (b.dataset.action === 'sp-link-einfuegen') void ausZwischenablage(t, b, id);
    else if (b.dataset.action === 'sp-link-teilen') void kundenLinkKopieren(b, id);
    else if (b.dataset.action === 'sp-link-entfernen') void linkEntfernen(t, id);
  }, { signal });

  container.addEventListener('pointerdown', (e) => {
    const zelle = e.target.closest('.video-field-wrapper[data-video-id]');
    t._spZiel = zelle ? { id: zelle.dataset.videoId, at: Date.now() } : null;
  }, { signal });

  document.addEventListener('paste', (e) => {
    const ziel = t._spZiel;
    if (!ziel || Date.now() - ziel.at > ZIEL_MS || istEingabe(e.target) || istEingabe(document.activeElement)) return;
    if (!(window.canFeature?.('mediaUpload') ?? false)) return;
    const text = e.clipboardData?.getData('text/plain')?.trim();
    if (!istSharePointUrl(text) || !finde(t, ziel.id)) return;
    e.preventDefault();
    void linkSpeichern(t, ziel.id, text);
  }, { signal });
}
