// blocksExternBilder.js
// Kunde und Share-Gast mit Bearbeiten-Recht: Bilder in die Freien Bloecke
// einfuegen, Breite eigener Bilder aendern, eigene Bilder entfernen.
// Kein Speichern der ganzen Liste: jede Aktion ist ein RPC auf dem DB-Stand,
// das Ergebnis ersetzt den lokalen Stand (kein Undo, kein Konflikt-Dialog).
// (Prototype-Mixin von SkriptEditorBlocks)

import { skripteService } from '../../SkripteService.js';
import { normalisiereBloecke, indexVon } from '../dokument/blockModell.js';
import { pruefeSkriptBild, verkleinereBild, bildDateienAus } from '../dokument/skriptBild.js';

export const blocksExternBilderMethoden = {
  externAttach() {
    const r = this.root;
    r.classList.add('is-nur-bild');
    r.addEventListener('click', (e) => {
      const blockEl = e.target.closest?.('[data-block-typ="bild"][data-extern]');
      this.setAktiv(blockEl && r.contains(blockEl) ? blockEl.dataset.blockId : null);
    });
    r.addEventListener('dragover', (e) => this.onDragOver(e));
    r.addEventListener('dragleave', (e) => this.onDragLeave(e));
    r.addEventListener('drop', (e) => this.externDrop(e));
    this.markiereAktiv();
  },

  externDrop(e) {
    const dateien = bildDateienAus(e.dataTransfer);
    if (!dateien.length) return;
    e.preventDefault();
    const ziel = this.dropZiel(e);
    this.zeigeDropMarke(null);
    let nachId = ziel?.id || null;
    if (ziel?.position === 'vor') {
      const i = indexVon(this.bloecke, ziel.id);
      nachId = i > 0 ? this.bloecke[i - 1].id : null;
    }
    this.externBilderEinfuegen(dateien, nachId);
  },

  /** Ohne Ziel: hinter das gewaehlte eigene Bild, sonst ans Dokumentende. */
  async externBilderEinfuegen(dateien, nachId = this.aktiverBlockId) {
    const skriptId = this.skriptId;
    let nach = nachId || null;
    for (const file of dateien) {
      const fehler = pruefeSkriptBild(file);
      if (fehler) {
        window.toastSystem?.error(fehler);
        continue;
      }
      this.uploads += 1;
      this.view._toolbar?.aktualisieren();
      try {
        const { blob, breite, hoehe } = await verkleinereBild(file);
        const pfad = await skripteService.uploadSkriptBild(skriptId, blob);
        const res = await skripteService.externBildEinfuegen(skriptId, {
          pfad, breitePx: breite, hoehePx: hoehe, nachId: nach
        });
        if (skriptId !== this.skriptId) return;
        this.externStand(res);
        const block = this.bloecke.find((b) => b.typ === 'bild' && b.pfad === pfad);
        if (block) {
          nach = block.id;
          this.setAktiv(block.id);
        }
      } catch (err) {
        window.toastSystem?.error(err.message || 'Bild konnte nicht hochgeladen werden.');
      } finally {
        this.uploads -= 1;
        this.view._toolbar?.aktualisieren();
      }
    }
  },

  async externBildBreite(id, breite) {
    if (!id || !breite) return;
    const skriptId = this.skriptId;
    try {
      const res = await skripteService.externBildBreite(skriptId, id, breite);
      if (skriptId === this.skriptId) this.externStand(res);
    } catch (err) {
      window.toastSystem?.error(err.message || 'Bildbreite nicht gespeichert.');
    }
  },

  async externBildEntfernen(id) {
    if (!id) return;
    const modal = window.confirmationModal;
    if (modal) {
      const antwort = await modal.open({
        title: 'Bild entfernen?',
        message: 'Das Bild verschwindet aus dem Skript.',
        confirmText: 'Entfernen',
        cancelText: 'Abbrechen'
      });
      if (!antwort?.confirmed) return;
    }
    const skriptId = this.skriptId;
    try {
      const res = await skripteService.externBildEntfernen(skriptId, id);
      if (skriptId !== this.skriptId) return;
      this.aktiverBlockId = null;
      this.externStand(res);
    } catch (err) {
      window.toastSystem?.error(err.message || 'Bild nicht entfernt.');
    }
  },

  /** RPC-Ergebnis { bloecke, rev } uebernehmen und neu rendern. */
  externStand(res) {
    this.bloecke = normalisiereBloecke(res?.bloecke ?? null);
    this.rev = Number(res?.rev) || 0;
    this.dirty = false;
    const skript = this.view.skript;
    if (skript?.id === this.skriptId) {
      skript.dokument_bloecke = this.bloecke;
      skript.dokument_bloecke_rev = this.rev;
    }
    this.renderBloecke();
  },
};
