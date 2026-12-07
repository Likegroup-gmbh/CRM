// uploadDrawerTabs.js
// Tab-Leiste des Upload-Drawers (Mixin über installUploadDrawerTabs(proto)): Tabs mit Zähler
// und Laufpunkt, Wechsel der Panes, Umschalter Liste/Raster je Tab.

import { escapeHtml as esc } from '../../../core/format.js';
import { bindSegmentSwitches, moveSegmentThumb, setSegmentValue } from '../../../core/components/SegmentSwitch.js';
import { ANSICHT_ID, ansichtFuer, ansichtMerken, ansichtSchalterHtml } from './uploadAnsicht.js';
import { hatAktiveJobs } from './uploadFortschritt.js';
import { VIDEO_KINDS } from '../videoTabRender.js';
import { STORY_KINDS } from '../storysTabRender.js';

function tabListe(d) {
  return [
    { tab: 'video', label: 'Video', handler: d.videoTab, kinds: VIDEO_KINDS },
    d.ohneStorys ? null : { tab: 'storys', label: 'Storys', handler: d.storysTab, kinds: STORY_KINDS },
    { tab: 'bilder', label: 'Stills', handler: d.bilderTab, kinds: [] },
  ].filter(Boolean);
}

const laeuft = (d, t) => t.handler.isUploading || hatAktiveJobs(d.videoId, t.kinds);

export function installUploadDrawerTabs(proto) {
  proto._tabsHtml = function () {
    if (this._activeTab === 'custom') {
      return `<div class="ud-tabs"><span class="ud-tab is-aktiv">${esc(this.customMeta?.columnName || 'Upload')}</span></div>`;
    }
    const tabs = tabListe(this).map(t => `
      <button type="button" class="ud-tab${t.tab === this._activeTab ? ' is-aktiv' : ''}" role="tab"
        data-drawer-tab="${t.tab}" aria-selected="${t.tab === this._activeTab}">
        <span class="ud-tab__lauf"${laeuft(this, t) ? '' : ' hidden'} title="Upload läuft"></span>
        <span>${t.label}</span>
        <span class="ud-tab__zahl"${t.handler.anzahl ? '' : ' hidden'}>${t.handler.anzahl}</span>
      </button>`).join('');
    return `
      <div class="ud-tabs">
        <div class="ud-tabs__liste" role="tablist">${tabs}</div>
        <div class="ud-tabs__ansicht">${ansichtSchalterHtml(ansichtFuer(this._activeTab))}</div>
      </div>`;
  };

  /** Zähler und Laufpunkte; die Tab-Handler rufen das nach jedem Rendern auf. */
  proto._tabsAktualisieren = function () {
    const panel = document.getElementById(this.drawerId);
    if (!panel) return;
    tabListe(this).forEach((t) => {
      const btn = panel.querySelector(`.ud-tab[data-drawer-tab="${t.tab}"]`);
      if (!btn) return;
      const zahl = btn.querySelector('.ud-tab__zahl');
      if (zahl) {
        zahl.textContent = String(t.handler.anzahl);
        zahl.hidden = !t.handler.anzahl;
      }
      const lauf = btn.querySelector('.ud-tab__lauf');
      if (lauf) lauf.hidden = !laeuft(this, t);
    });
  };

  proto._switchTab = function (tabName) {
    if (this.isAnyUploadActive() || tabName === this._activeTab) return;
    this._activeTab = tabName;
    const panel = document.getElementById(this.drawerId);
    panel?.querySelectorAll('.ud-tab[data-drawer-tab]').forEach((btn) => {
      const an = btn.dataset.drawerTab === tabName;
      btn.classList.toggle('is-aktiv', an);
      btn.setAttribute('aria-selected', String(an));
    });
    panel?.querySelectorAll('.ud-pane').forEach((pane) => { pane.hidden = pane.dataset.pane !== tabName; });

    const gruppe = panel?.querySelector(`[data-seg="${ANSICHT_ID}"]`);
    if (gruppe) {
      setSegmentValue(gruppe, ansichtFuer(tabName));
      moveSegmentThumb(gruppe, { animate: false });
    }
    if (tabName === 'storys') this.storysTab.ensureInitialized();
    if (tabName === 'bilder') this.bilderTab.ensureInitialized();
  };

  proto._bindTabs = function (panel) {
    panel.querySelectorAll('.ud-tab[data-drawer-tab]').forEach((btn) => {
      btn.addEventListener('click', () => this._switchTab(btn.dataset.drawerTab));
    });
    const leiste = panel.querySelector('.ud-tabs__ansicht');
    this._segmentAbmelden = bindSegmentSwitches(leiste, (id, wert) => {
      if (id !== ANSICHT_ID) return;
      ansichtMerken(this._activeTab, wert);
      this._handlerFuer(this._activeTab)?._ansichtGeaendert();
    });
  };

  proto._handlerFuer = function (tab) {
    return tabListe(this).find(t => t.tab === tab)?.handler || null;
  };
}
