// SharesAdminPage.js
// Admin-/Mitarbeiter-Übersicht aller Zugänge (list_shares) inkl. Teilnehmer.

import { renderEmptyStateRow } from '../../core/components/EmptyState.js';
import { escapeHtml } from '../../core/format.js';
import { shareApi } from '../share/shareApi.js';
import { RECHTE_TEXT, ZUGANGSART_TEXT, rechteFuer } from '../share/shareKonfig.js';

const ENTITY_META = {
  kampagne: { label: 'Kampagne', table: 'kampagne', nameColumns: ['eigener_name', 'kampagnenname'], route: (id) => `/kampagne/${id}` },
  sourcing: { label: 'Castings', table: 'creator_auswahl', nameColumns: ['name'], route: (id) => `/castings/${id}` },
  strategie: { label: 'Konzepte', table: 'strategie', nameColumns: ['name'], route: (id) => `/konzepte/${id}` },
  skript: { label: 'Skript', table: 'skripte', nameColumns: ['titel'], route: (id) => `/skripte/${id}` },
  creator_list: { label: 'Masterliste', table: 'creator_list', nameColumns: ['name'], route: (id) => `/creator-lists/${id}` },
};

const ZUGANGSART_FILTER = [['', 'Alle Zugangsarten'], ['code', ZUGANGSART_TEXT.code], ['link', ZUGANGSART_TEXT.link]];

export class SharesAdminPage {
  constructor() {
    this.shares = [];
    this.entityNames = new Map();
    this.showRevoked = false;
    this.zugangsart = '';
    this._abort = null;
  }

  async init() {
    if (!window.isInternal?.()) {
      window.content.innerHTML = '<div class="error-message"><p>Keine Berechtigung.</p></div>';
      return;
    }

    window.setHeadline('Geteilte Listen');
    window.content.innerHTML = `
      <div class="table-loading-container table-loading-min">
        <div class="table-loading-spinner"></div>
      </div>
    `;

    await this.loadData();
    this.render();
  }

  destroy() {
    if (this._abort) {
      this._abort.abort();
      this._abort = null;
    }
  }

  async loadData() {
    const { data, error } = await window.supabase
      .from('list_shares')
      .select('id, token, zugangsart, entity_type, entity_id, label, rechte, created_at, last_access_at, revoked_at, expires_at, ends_with_kampagne, ersteller:created_by (name), share_participants (id, name, last_seen_at)')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Fehler beim Laden der Shares:', error);
      this.shares = [];
      return;
    }
    this.shares = data || [];

    this.entityNames = new Map();
    for (const [type, meta] of Object.entries(ENTITY_META)) {
      const ids = [...new Set(this.shares.filter(s => s.entity_type === type).map(s => s.entity_id))];
      if (ids.length === 0) continue;
      const { data: rows } = await window.supabase
        .from(meta.table)
        .select(`id, ${meta.nameColumns.join(', ')}`)
        .in('id', ids);
      (rows || []).forEach(row => {
        const name = meta.nameColumns.map(c => row[c]).find(v => v && String(v).trim()) || 'Unbenannt';
        this.entityNames.set(`${type}:${row.id}`, name);
      });
    }
  }

  render() {
    this._abort?.abort();
    this._abort = new AbortController();
    const { signal } = this._abort;

    const visible = this.shares
      .filter(s => this.showRevoked || !s.revoked_at)
      .filter(s => !this.zugangsart || (s.zugangsart || 'code') === this.zugangsart);

    const rows = visible.map(share => {
      const meta = ENTITY_META[share.entity_type] || { label: share.entity_type, route: () => '#' };
      const entityName = this.entityNames.get(`${share.entity_type}:${share.entity_id}`) || '–';
      const isRevoked = !!share.revoked_at;
      const lastAccess = share.last_access_at
        ? new Date(share.last_access_at).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
        : '–';
      const created = new Date(share.created_at).toLocaleDateString('de-DE');
      const participants = (share.share_participants || []).map(p => p.name).filter(Boolean).join(', ') || '–';
      const art = share.zugangsart || 'code';
      const rechte = rechteFuer(share.entity_type, art);
      const expiry = share.expires_at
        ? new Date(share.expires_at).toLocaleDateString('de-DE')
        : (share.ends_with_kampagne ? 'mit Kampagne' : '–');

      return `
        <tr class="${isRevoked ? 'share-row--revoked' : ''}" data-share-id="${share.id}">
          <td><a href="${meta.route(share.entity_id)}" data-route="${meta.route(share.entity_id)}" class="share-entity-link table-link">${this.escape(entityName)}</a></td>
          <td>${meta.label}</td>
          <td>${this.escape(share.label || 'Zugang')}</td>
          <td><span class="share-admin-art share-admin-art--${art}">${ZUGANGSART_TEXT[art] || art}</span></td>
          <td>${this.escape(participants)}</td>
          <td>
            ${isRevoked || rechte.length < 2
              ? `<span>${RECHTE_TEXT[share.rechte] || share.rechte}</span>`
              : `<select class="input share-admin-rechte share-admin-rechte-select" data-share-id="${share.id}">
                  ${rechte.map(r => `<option value="${r}" ${share.rechte === r ? 'selected' : ''}>${RECHTE_TEXT[r]}</option>`).join('')}
                </select>`}
          </td>
          <td>${this.escape(share.ersteller?.name || '–')}</td>
          <td>${created}</td>
          <td>${expiry}</td>
          <td>${lastAccess}</td>
          <td>
            ${isRevoked
              ? '<span class="status-badge">Widerrufen</span>'
              : `<button type="button" class="mdc-btn mdc-btn--secondary share-admin-revoke" data-share-id="${share.id}">Widerrufen</button>`}
          </td>
        </tr>
      `;
    }).join('');

    window.content.innerHTML = `
      <div class="content-section">
        <div class="page-header">
          <h2 class="page-header-title">Geteilte Listen</h2>
          <div class="page-header-right">
            <select class="input share-admin-zugangsart" id="shares-zugangsart" aria-label="Zugangsart">
              ${ZUGANGSART_FILTER.map(([wert, text]) => `<option value="${wert}" ${this.zugangsart === wert ? 'selected' : ''}>${text}</option>`).join('')}
            </select>
            <label class="share-admin-archived-label">
              <input type="checkbox" id="shares-show-revoked" ${this.showRevoked ? 'checked' : ''}>
              Widerrufene anzeigen
            </label>
          </div>
        </div>
        <div class="table-container">
          <table class="data-table">
            <thead>
              <tr>
                <th>Liste</th>
                <th>Typ</th>
                <th>Zugang</th>
                <th>Zugangsart</th>
                <th>Teilnehmer</th>
                <th>Rechte</th>
                <th>Geteilt von</th>
                <th>Geteilt am</th>
                <th>Ablauf</th>
                <th>Letzter Zugriff</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${rows || renderEmptyStateRow({ icon: 'list', title: 'Keine geteilten Listen vorhanden' }, 11)}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('shares-show-revoked')?.addEventListener('change', (e) => {
      this.showRevoked = e.target.checked;
      this.render();
    }, { signal });

    document.getElementById('shares-zugangsart')?.addEventListener('change', (e) => {
      this.zugangsart = e.target.value;
      this.render();
    }, { signal });

    document.querySelectorAll('.share-admin-revoke').forEach(btn => {
      btn.addEventListener('click', () => this.revoke(btn.dataset.shareId), { signal });
    });

    document.querySelectorAll('.share-admin-rechte').forEach(select => {
      select.addEventListener('change', () => this.updateRechte(select.dataset.shareId, select.value), { signal });
    });

    document.querySelectorAll('.share-entity-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        window.navigateTo(link.dataset.route);
      }, { signal });
    });
  }

  async revoke(shareId) {
    const res = await shareApi.revoke(shareId);
    if (!res.ok) {
      window.toastSystem?.show(res.fehler || 'Widerruf fehlgeschlagen', 'error');
      return;
    }
    window.toastSystem?.show('Zugang widerrufen', 'success');
    const share = this.shares.find(s => s.id === shareId);
    if (share) share.revoked_at = new Date().toISOString();
    this.render();
  }

  async updateRechte(shareId, rechte) {
    const res = await shareApi.update(shareId, { rechte });
    if (!res.ok) {
      window.toastSystem?.show(res.fehler || 'Rechte-Änderung fehlgeschlagen', 'error');
      this.render();
      return;
    }
    const share = this.shares.find(s => s.id === shareId);
    if (share) share.rechte = rechte;
    window.toastSystem?.show('Rechte aktualisiert', 'success');
  }

  escape(str) {
    return escapeHtml(str || '');
  }
}

export const sharesAdminPage = new SharesAdminPage();
