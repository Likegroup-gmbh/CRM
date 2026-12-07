// LinkSkriptDrawer.js
// Drawer zum Verknuepfen eines Kampagnen-Videos mit einem Skript (aus der Tabelle).
// Skripte der Kampagne als randlose Tabelle mit Suche, Markup in linkSkriptRender.js.

import { buildVideoDisplayName } from '../strategie/VideoPickerOptions.js';
import { skripteService } from './SkripteService.js';
import { skriptEditorPath } from './SkripteUtils.js';
import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { drawerLinkKlick } from '../../core/ui/drawerTabelle.js';
import { DRAWER_ID, geruestHtml, leerZeile, skriptTitel, zeilenHtml } from './linkSkriptRender.js';

function creatorDisplayName(creator) {
  return `${creator?.vorname || ''} ${creator?.nachname || ''}`.trim() || 'Unbekannt';
}

function skripteText(n) {
  return n === 1 ? '1 Skript' : `${n} Skripte`;
}

/**
 * Gleicher Ausschnitt wie im Skripte-Tab: Produktion und Linie der Kooperation.
 * Kooperationen ohne Linie stehen in jeder Linie, für sie gilt die aktive Linie der Tabelle.
 * Ohne Produktion bleiben alle Skripte der Kampagne.
 */
export function skriptAuswahlFilter(kampagneId, kooperation, tabelle = {}) {
  return {
    kampagneId,
    produktionId: kooperation?.produktion_id || tabelle.produktionId || null,
    briefingId: kooperation?.briefing_id || tabelle.briefingId || null
  };
}

/** Ein bereits verknüpftes Skript bleibt wählbar, auch wenn es außerhalb der Linie liegt. */
export function mitVerknuepftemSkript(skripte, video) {
  const liste = skripte || [];
  const verknuepft = video?.skript;
  if (!video?.skript_id || !verknuepft?.id || liste.some((s) => s.id === video.skript_id)) return liste;
  return [verknuepft, ...liste];
}

export class LinkSkriptDrawer {
  constructor() {
    this.drawerId = DRAWER_ID;
    this.video = null;
    this.kooperation = null;
    this.kampagneId = null;
    this.tabelle = {};
    this.onSuccess = null;
    this.skripte = [];
    this.linkedBySkriptId = new Map();
    this.selectedSkriptId = null;
    this.suchbegriff = '';
    this.ladeFehler = false;
    this.speichert = false;
  }

  async open({ video, kooperation, kampagneId, produktionId = null, briefingId = null, onSuccess }) {
    this.video = video;
    this.kooperation = kooperation;
    this.kampagneId = kampagneId;
    this.tabelle = { produktionId, briefingId };
    this.onSuccess = onSuccess;
    this.selectedSkriptId = video?.skript_id || null;
    this.suchbegriff = '';
    this.ladeFehler = false;
    this.speichert = false;

    this.createDrawer();
    try {
      await this.loadData();
    } catch (error) {
      console.error('Fehler beim Laden der Skripte:', error);
      this.ladeFehler = true;
    }
    if (!this.panel()) return;
    if (this.selectedSkriptId && !this.skripte.some(s => s.id === this.selectedSkriptId)) this.selectedSkriptId = null;
    this.renderTabelle();
  }

  panel() {
    return document.getElementById(this.drawerId);
  }

  createDrawer() {
    this.removeDrawer();

    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${this.drawerId}-overlay`;

    const panel = document.createElement('div');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `${this.drawerId}-titel`);
    panel.className = 'drawer-panel drawer-panel--tabelle link-skript-drawer';
    panel.id = this.drawerId;

    const kontext = [
      creatorDisplayName(this.kooperation?.creator),
      this.kooperation?.name,
      buildVideoDisplayName(this.video, this.kooperation)
    ].filter(Boolean).join(' · ');
    const istVerknuepft = !!this.video?.skript_id;
    panel.innerHTML = geruestHtml({
      kontext,
      istVerknuepft,
      editorPfad: istVerknuepft ? skriptEditorPath(this.video.skript_id) : ''
    });

    overlay.addEventListener('click', () => this.close());
    this.bindEvents(panel);
    document.body.appendChild(overlay);
    document.body.appendChild(panel);

    requestAnimationFrame(() => panel.classList.add('show'));
  }

  async loadData() {
    this.skripte = [];
    this.linkedBySkriptId = new Map();

    if (!this.kampagneId) return;

    const geladen = await skripteService.loadSkripte(skriptAuswahlFilter(this.kampagneId, this.kooperation, this.tabelle));
    this.skripte = mitVerknuepftemSkript(geladen, this.video);

    const { data: kooperationen } = await window.supabase
      .from('kooperationen')
      .select('id')
      .eq('kampagne_id', this.kampagneId);

    const koopIds = (kooperationen || []).map((k) => k.id);
    if (koopIds.length === 0) return;

    const { data: linkedVideos, error: linkError } = await window.supabase
      .from('kooperation_videos')
      .select('id, skript_id')
      .in('kooperation_id', koopIds)
      .not('skript_id', 'is', null);

    if (linkError) throw linkError;
    (linkedVideos || []).forEach((v) => {
      if (!v.skript_id) return;
      if (!this.linkedBySkriptId.has(v.skript_id)) this.linkedBySkriptId.set(v.skript_id, new Set());
      this.linkedBySkriptId.get(v.skript_id).add(v.id);
    });
  }

  sichtbareSkripte() {
    const term = this.suchbegriff.trim().toLowerCase();
    if (!term) return this.skripte;
    return this.skripte.filter(s => (
      `${skriptTitel(s)} ${s.hook || ''} ${s.produkt?.name || ''}`.toLowerCase().includes(term)
    ));
  }

  renderTabelle() {
    const panel = this.panel();
    if (!panel) return;
    const liste = panel.querySelector('[data-liste]');
    const treffer = this.sichtbareSkripte();
    if (this.ladeFehler) liste.innerHTML = leerZeile('Skripte konnten nicht geladen werden.');
    else if (!this.kampagneId) liste.innerHTML = leerZeile('Keine Kampagne zugeordnet.');
    else if (!this.skripte.length) liste.innerHTML = leerZeile('Keine Skripte im Skripte-Tab dieser Linie vorhanden. Lege zuerst ein Skript im Skripte-Modul an.');
    else if (!treffer.length) liste.innerHTML = leerZeile('Kein Treffer.');
    else liste.innerHTML = zeilenHtml(treffer, { gewaehlt: this.selectedSkriptId, verknuepft: this.linkedBySkriptId });
    panel.querySelector('[data-zaehler]').textContent = this.ladeFehler ? '' : skripteText(treffer.length);
    this.aktualisiereFooter();
  }

  aktualisiereFooter() {
    const panel = this.panel();
    if (!panel) return;
    const aktuell = this.video?.skript_id || null;
    const gewaehlt = this.selectedSkriptId;
    panel.querySelector('[data-status]').textContent = !gewaehlt
      ? 'Nichts ausgewählt'
      : gewaehlt === aktuell ? 'Bereits verknüpft' : '1 Skript gewählt';
    panel.querySelector('[data-action="verknuepfen"]').disabled = !gewaehlt || gewaehlt === aktuell || this.speichert;
  }

  waehle(skriptId) {
    this.selectedSkriptId = this.selectedSkriptId === skriptId ? null : skriptId;
    this.panel()?.querySelectorAll('[data-liste] tr[data-skript-id]').forEach((zeile) => {
      const an = zeile.dataset.skriptId === this.selectedSkriptId;
      zeile.classList.toggle('is-gewaehlt', an);
      zeile.querySelector('[data-skript-wahl]').checked = an;
    });
    this.aktualisiereFooter();
  }

  bindEvents(panel) {
    panel.querySelector('.drawer-close-btn').addEventListener('click', () => this.close());
    panel.querySelector('[data-action="close"]').addEventListener('click', () => this.close());

    panel.querySelector('[data-action="open-linked-skript"]')?.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.video?.skript_id) return;
      this.close();
      window.navigateTo(skriptEditorPath(this.video.skript_id));
    });

    const suche = panel.querySelector('[data-suche]');
    suche.addEventListener('input', () => {
      this.suchbegriff = suche.value;
      this.renderTabelle();
    });

    panel.querySelector('[data-liste]').addEventListener('click', (e) => {
      if (drawerLinkKlick(e, () => this.close())) return;
      const zeile = e.target.closest('tr[data-skript-id]');
      if (zeile) this.waehle(zeile.dataset.skriptId);
    });

    panel.querySelector('[data-action="verknuepfen"]').addEventListener('click', () => this.handleLink());
    panel.querySelector('[data-action="entfernen"]')?.addEventListener('click', () => this.handleUnlink());
  }

  async handleLink() {
    if (!this.selectedSkriptId || !this.video?.id || this.speichert) return;

    const btn = this.panel()?.querySelector('[data-action="verknuepfen"]');
    this.speichert = true;
    btn?.classList.add('is-loading');
    this.aktualisiereFooter();
    try {
      const skript = this.skripte.find((s) => s.id === this.selectedSkriptId);
      await skripteService.verknuepfeMitVideo(this.video.id, this.selectedSkriptId, {
        freigegeben: skript ? skript.status === 'freigegeben' : undefined
      });

      window.toastSystem?.show('Skript erfolgreich verknüpft', 'success');
      window.dispatchEvent(new CustomEvent('skriptLinked', {
        detail: { skriptId: this.selectedSkriptId, videoId: this.video.id }
      }));

      if (this.onSuccess) await this.onSuccess();
      this.close();
    } catch (error) {
      console.error('Fehler beim Verknüpfen:', error);
      window.toastSystem?.show('Fehler beim Verknüpfen', 'error');
      this.speichert = false;
      btn?.classList.remove('is-loading');
      this.aktualisiereFooter();
    }
  }

  async handleUnlink() {
    if (!this.video?.id) return;

    const result = await window.confirmationModal?.open({
      title: 'Verknüpfung entfernen?',
      message: 'Möchten Sie die Verknüpfung zwischen diesem Video und dem Skript entfernen?',
      confirmText: 'Entfernen',
      cancelText: 'Abbrechen',
      danger: true
    });

    if (!result?.confirmed) return;

    try {
      await skripteService.loeseVerknuepfung(this.video.id);
      window.toastSystem?.show('Verknüpfung entfernt', 'success');
      if (this.onSuccess) await this.onSuccess();
      this.close();
    } catch (error) {
      console.error('Fehler beim Entfernen:', error);
      window.toastSystem?.show('Fehler beim Entfernen', 'error');
    }
  }

  close() {
    const panel = this.panel();
    if (panel) {
      panel.classList.remove('show');
      setTimeout(() => this.removeDrawer(), DRAWER_EXIT_MS);
    } else {
      this.removeDrawer();
    }
  }

  removeDrawer() {
    document.getElementById(`${this.drawerId}-overlay`)?.remove();
    document.getElementById(this.drawerId)?.remove();
  }

  destroy() {
    this.close();
  }
}

export default LinkSkriptDrawer;
