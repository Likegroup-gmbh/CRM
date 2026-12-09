// videoBrowserDetailRender.js
// Detailbereich des Spaltenbrowsers als Mixin für den VideoBrowser-Controller: Voll- und Teil-Render,
// Player, Vorwärmen der Medien und Dauer in der Eigenschaftszeile.

import { mountPlayer } from './VideoBrowserPlayer.js';
import { saveWiedergabeMessung } from './VideoBrowserAdapter.js';
import { prefetchLinks, warmNeighbors } from './videoBrowserMedia.js';
import { prefetchPosters } from '../../core/media/PosterCache.js';
import { renderDetail } from './videoBrowserRender.js';
import { finalBarHtml, headHtml, metaHtml } from './videoBrowserRenderItem.js';
import { tabsHtml } from './videoBrowserRenderTabs.js';
import { commentsOf } from './videoBrowserRenderComments.js';
import { ladeFreieOrdner } from './videoBrowserAblage.js';
import { highlightComment, syncPinTime } from './videoBrowserComments.js';
import { syncCaptionClamp } from './videoBrowserCaption.js';
import { setDetailTab } from './videoBrowserTabs.js';
import { closeTagField, refreshTagField } from './videoBrowserTagField.js';
import { formatTime } from '../../core/media/mediaPlayerIcons.js';

/** Spätestens dann werden die Nachbarn vorgewärmt, auch wenn das aktive Video noch lädt. */
const WARM_GATE_MS = 4000;

export function installDetailRender(proto) {
  Object.assign(proto, {
    /**
     * Medien vorbereiten, bevor geklickt wird: Links der Dateien im offenen Ordner und der
     * Ordner mit nur einer Datei (werden beim Öffnen automatisch gewählt). Die Nachbarn der
     * gewählten Datei werden erst vorgewärmt, wenn das aktive Video durchspielbar ist (oder
     * nach WARM_GATE_MS), damit sie ihm keine Bandbreite wegnehmen.
     */
    _prefetchMedia(ctx) {
      clearTimeout(this._warmTimer);
      const gen = this._warmGen = (this._warmGen || 0) + 1;
      const { row, folder, item } = ctx.resolved;
      const candidates = [...(folder?.items || [])];
      for (const f of row?.folders || []) {
        if (f.kind !== 'raw' && f.items.length === 1) candidates.push(f.items[0]);
      }
      prefetchLinks(candidates);
      prefetchPosters(candidates);
      if (!folder || !item) return;
      const i = folder.items.findIndex(x => x.id === item.id);
      const neighbors = [folder.items[i - 1], folder.items[i + 1]].filter(Boolean);
      if (!neighbors.length) return;
      const fallback = new Promise((resolve) => { this._warmTimer = setTimeout(resolve, WARM_GATE_MS); });
      Promise.race([this.player?.whenReady?.() || Promise.resolve(), fallback]).then(() => {
        if (!this.destroyed && gen === this._warmGen) warmNeighbors(neighbors);
      });
    },

    /** Stimmt die Datei im Detail mit der Auswahl überein (und läuft der Player), reicht ein Teil-Render. */
    _canPatch(ctx) {
      const { item } = ctx.resolved;
      return !!item && this._shownKey === item.id
        && !!this.detailInner.querySelector('[data-vb-region="head"]');
    },

    _renderDetail(ctx, { animate = false } = {}) {
      this._destroyPlayer();
      this._closeTagField();
      this.renaming = null;
      this.renamingFile = null;
      this.captionEdit = null;
      this.detailInner.innerHTML = renderDetail(ctx);
      syncCaptionClamp(this);
      void ladeFreieOrdner(this);

      const host = this.detailInner.querySelector('[data-vb-player-host]');
      const { row, item } = ctx.resolved;
      this._shownKey = item?.id || null;
      if (host && item) {
        const comments = commentsOf(row, item);
        this._lastTime = 0;
        this.player = mountPlayer(host, {
          item,
          ratio: item.ratio,
          comments,
          motion: this.motion,
          onTime: (sec) => { this._lastTime = sec; syncPinTime(this, sec, item.id); },
          onMarker: (commentId) => {
            // Ein Klick auf einen Marker zeigt den Kommentar: erst in den Tab, dann hervorheben
            setDetailTab(this, 'kommentare');
            highlightComment(this, commentId);
          },
          onMessung: (messung) => saveWiedergabeMessung(messung, { team: this.team })
        });
        this._fillDuration();
      }

      if (animate) this.motion.detailIn(this.detailEl);
    },

    /**
     * Teil-Render: Kopf (ohne laufende Titelbearbeitung), Final-Leiste und Tabs werden ersetzt.
     * Die Vorschau bleibt unberührt, die Wiedergabe läuft weiter. Ein Textfeld mit Fokus im Tab
     * (Kommentar, Dateiname) wird nicht überschrieben.
     */
    _patchDetail(ctx) {
      const inner = this.detailInner;
      const { row, item } = ctx.resolved;
      const swap = (name, html) => {
        const el = inner.querySelector(`[data-vb-region="${name}"]`);
        if (el) el.innerHTML = html;
        return el;
      };

      if (this.renaming) swap('meta', metaHtml(ctx));
      else swap('head', headHtml(ctx));

      // Der Fokus bleibt auf dem Schalter, auch wenn sein Element neu entsteht
      const finalBefore = inner.querySelector('[data-vb-final-toggle]')?.getAttribute('aria-pressed');
      const finalRegion = inner.querySelector('[data-vb-region="final"]');
      const hadFocus = !!finalRegion && finalRegion.contains(document.activeElement);
      swap('final', finalBarHtml(ctx));
      const finalToggle = inner.querySelector('[data-vb-final-toggle]');
      if (hadFocus && finalToggle) finalToggle.focus({ preventScroll: true });
      if (finalToggle && finalBefore != null && finalBefore !== finalToggle.getAttribute('aria-pressed')) {
        this.motion.starPop(finalToggle.querySelector('[data-vb-final-star]'));
      }

      const active = document.activeElement;
      const typing = !!active && inner.contains(active) && /^(INPUT|TEXTAREA)$/.test(active.tagName)
        && !!active.closest('[data-vb-region="tabs"]');
      const tabs = inner.querySelector('[data-vb-region="tabs"]');
      if (tabs && typing) {
        const count = tabs.querySelector('[data-vb-tab-count]');
        if (count) count.textContent = String(commentsOf(row, item).length);
      } else if (tabs) {
        this._closeTagField();
        tabs.innerHTML = tabsHtml(ctx);
        syncCaptionClamp(this);
        syncPinTime(this, this._lastTime, item.id);
        this._fillDuration();
      }
      this.player?.setMarkers?.(commentsOf(row, item));
    },

    /** Dauer aus dem Player in die Eigenschaftszeile schreiben, sobald die Datei sie kennt. */
    _fillDuration() {
      const fill = () => {
        if (this.destroyed) return;
        const dur = this.player?.getDuration?.();
        const el = this.detailInner?.querySelector('[data-vb-prop-duration]');
        if (el && dur > 0) el.textContent = formatTime(dur);
      };
      fill();
      this.player?.whenReady?.().then(fill);
    },

    _closeTagField() {
      closeTagField(this, { focus: false });
    },

    /** Chips und Auswahlliste des Tag-Feldes nach einer Änderung angleichen (ruft videoBrowserTags.js). */
    _refreshTagField() {
      refreshTagField(this);
    },

    _destroyPlayer() {
      this.player?.destroy();
      this.player = null;
    }
  });
}
