// Aktionen an bestehenden Zugängen im Teilen-Dropdown (⋯): umbenennen, per Mail senden, neuer Code,
// neuer Link, Code hinzufügen, Rechte, widerrufen; dazu Link kopieren aus der Zeile. Alles über shareApi
// (Edge Function share-list). Mixin für SharePopover.

import { kopieren, kopierenImKlick } from '../ablage/linkKopieren.js';
import { confirmationModal } from '../ConfirmationModal.js';
import { escapeHtml } from '../format.js';
import { mountShareEmailField } from './shareEmailField.js';
import { tokenAusLink } from './sharePopoverErgebnis.js';
import { shareApi } from '../../modules/share/shareApi.js';

const KEINE_ZUORDNUNG = 'Keine Mail. Zuerst Unternehmen oder Marke zuordnen.';

export function installSharePopoverAktionen(proto) {
  Object.assign(proto, {
    rowAction(action, shareId) {
      if (action === 'share-rename') this.umbenennen(shareId);
      else if (action === 'share-mail') this.openRowMail(shareId);
      else if (action === 'share-rotate') this.rotate(shareId);
      else if (action === 'share-rotate-link') this.rotateLink(shareId);
      else if (action === 'share-add-code') this.addCode(shareId);
      else if (action === 'share-rechte') this.toggleRechte(shareId);
      else if (action === 'share-revoke') this.confirmRevoke(shareId);
    },

    share(shareId) {
      return this.shares.find((s) => s.id === shareId) || null;
    },

    async rotate(shareId, { leise = false } = {}) {
      const res = await shareApi.rotateCode(shareId);
      if (!res.ok || !res.code) {
        window.toastSystem?.error(res.fehler || 'Code konnte nicht erneuert werden.');
        return null;
      }
      this.codes[shareId] = res.code;
      this.frischNeu(shareId);
      if (!leise) window.toastSystem?.success('Neuer Code erzeugt. Wer mit dem alten angemeldet war, muss den neuen eingeben.');
      return res.code;
    },

    async rotateLink(shareId, { leise = false } = {}) {
      const res = await shareApi.rotateLink(shareId);
      if (!res.ok || !res.link) {
        window.toastSystem?.error(res.fehler || 'Link konnte nicht erneuert werden.');
        return null;
      }
      this.links[shareId] = res.link;
      const share = this.share(shareId);
      const warAbrufbar = Boolean(share?.link_abrufbar);
      if (share) share.link_abrufbar = true;
      // Ein älterer Link-Zugang bekommt jetzt sein Kopieren-Icon, dafür neu zeichnen.
      if (!warAbrufbar && !leise && this.ansicht === 'zugaenge') this.zeige('zugaenge');
      else this.frischNeu(shareId);
      if (!leise) window.toastSystem?.success('Neuer Link erzeugt. Der alte funktioniert nicht mehr.');
      return res.link;
    },

    /**
     * Link-Zugang oder Code-Zugang ohne Klartext-Token: Link vom Server holen und kopieren.
     * Safari verlangt das Schreiben in die Zwischenablage noch im Klick, daher läuft die Anfrage
     * als Promise in `kopierenImKlick`.
     */
    async linkHolen(shareId, btn) {
      if (!shareId || btn?.disabled) return false;
      const anfrage = shareApi.link(shareId);
      const imKlick = kopierenImKlick(anfrage.then((res) => ({ url: res.ok ? res.link : '' })));
      if (btn) btn.disabled = true;
      const res = await anfrage;
      if (btn) btn.disabled = false;
      if (!res.ok || !res.link) {
        const share = this.share(shareId);
        if (res.nichtAbrufbar && share) {
          share.link_abrufbar = false;
          if (this.ansicht === 'zugaenge') this.zeige('zugaenge');
        }
        window.toastSystem?.error(res.fehler || 'Link konnte nicht geladen werden.');
        return false;
      }
      if (!(await kopieren(res.link, imKlick))) {
        window.toastSystem?.warning('Kopieren fehlgeschlagen.');
        return false;
      }
      this.kopiertAnzeigen(btn, 'Link kopiert.');
      return true;
    },

    async addCode(shareId) {
      const { confirmed } = await confirmationModal.open({
        title: 'Code hinzufügen',
        message: 'Der Link bleibt gleich. Wer ihn öffnet, muss danach einen 6-stelligen Code und seinen Namen eingeben.',
        confirmText: 'Code hinzufügen',
      });
      if (!confirmed) return;
      const res = await shareApi.addCode(shareId);
      if (!res.ok || !res.code) {
        window.toastSystem?.error(res.fehler || 'Code konnte nicht hinzugefügt werden.');
        return;
      }
      this.codes[shareId] = res.code;
      const share = this.share(shareId);
      if (share) share.zugangsart = 'code';
      window.toastSystem?.success('Code hinzugefügt.');
      this.zeige('zugaenge');
    },

    async toggleRechte(shareId) {
      const share = this.share(shareId);
      if (!share) return;
      const rechte = share.rechte === 'feedback' ? 'ansehen' : 'feedback';
      const res = await shareApi.update(shareId, { rechte });
      if (!res.ok) {
        window.toastSystem?.error(res.fehler || 'Rechte-Änderung fehlgeschlagen.');
        return;
      }
      share.rechte = rechte;
      window.toastSystem?.success('Rechte aktualisiert.');
      this.zeige('zugaenge');
    },

    umbenennen(shareId) {
      const share = this.share(shareId);
      const name = this.el?.querySelector(`[data-share-id="${shareId}"] [data-sp-name]`);
      if (!share || !name) return;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'input share-popover__umbenennen';
      input.maxLength = 80;
      input.value = share.label || '';
      input.setAttribute('aria-label', 'Name des Zugangs');
      input.setAttribute('data-escape-eigen', '');
      name.replaceWith(input);
      input.focus();
      input.select();
      let fertig = false;
      const ende = async (speichern) => {
        if (fertig) return;
        fertig = true;
        const label = input.value.trim().slice(0, 80);
        if (speichern && label && label !== share.label) {
          const res = await shareApi.update(shareId, { label });
          if (res.ok) share.label = label;
          else window.toastSystem?.error(res.fehler || 'Umbenennen fehlgeschlagen.');
        }
        if (this.ansicht === 'zugaenge') this.zeige('zugaenge');
      };
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); ende(true); }
        else if (e.key === 'Escape') { e.preventDefault(); ende(false); }
      });
      input.addEventListener('blur', () => ende(true));
    },

    async confirmRevoke(shareId) {
      const share = this.share(shareId);
      const { confirmed } = await confirmationModal.open({
        title: 'Zugang widerrufen',
        message: `„${escapeHtml(share?.label || 'Zugang')}“ verliert sofort den Zugriff. Der Link funktioniert danach nicht mehr.`,
        confirmText: 'Widerrufen',
      });
      if (!confirmed) return;
      const res = await shareApi.revoke(shareId);
      if (!res.ok) {
        window.toastSystem?.error(res.fehler || 'Widerruf fehlgeschlagen.');
        return;
      }
      delete this.codes[shareId];
      delete this.links[shareId];
      window.toastSystem?.success('Zugang widerrufen.');
      await this.loadShares();
    },

    openRowMail(shareId) {
      if (this.rowMail?.shareId === shareId) {
        this.rowMail.field.input.focus();
        return;
      }
      this.closeRowMail();
      const box = this.el?.querySelector(`[data-row-mail="${shareId}"]`);
      if (!box) return;
      const share = this.share(shareId);
      const neuerLink = share?.zugangsart === 'link' && !share.link_abrufbar && !this.links[shareId];
      box.hidden = false;
      box.innerHTML = `
        <div data-row-mail-field></div>
        ${neuerLink ? '<p class="share-plan-note">Für Gäste wird beim Senden ein neuer Link erzeugt. Der bisherige funktioniert dann nicht mehr.</p>' : ''}
        <div class="share-row-mail-aktionen">
          <button type="button" class="share-inline-btn" data-row-mail-cancel>Abbrechen</button>
          <button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-row-mail-send>Senden</button>
        </div>`;
      const field = mountShareEmailField(box.querySelector('[data-row-mail-field]'), {
        idPrefix: `share-resend-${shareId}`,
        placeholder: 'Name oder E-Mail …',
      });
      this.rowMail = { shareId, field, box, sending: false };
      box.querySelector('[data-row-mail-send]').addEventListener('click', () => this.sendRowMail());
      box.querySelector('[data-row-mail-cancel]').addEventListener('click', () => this.closeRowMail());
      this.popover?.platziere();
      field.input.focus({ preventScroll: true });
    },

    closeRowMail() {
      if (!this.rowMail) return;
      const { field, box } = this.rowMail;
      this.rowMail = null;
      field.destroy();
      if (box.isConnected) {
        box.hidden = true;
        box.innerHTML = '';
      }
    },

    async sendRowMail() {
      const rowMail = this.rowMail;
      if (!rowMail || rowMail.sending) return;
      if (!rowMail.field.commit({ warn: true })) return;
      const emails = rowMail.field.emails;
      if (!emails.length) {
        window.toastSystem?.warning('Bitte mindestens eine E-Mail eintragen.');
        return;
      }
      const btn = rowMail.box.querySelector('[data-row-mail-send]');
      rowMail.sending = true;
      btn.disabled = true;
      btn.textContent = 'Wird gesendet …';
      const ok = await this.resend(rowMail.shareId, emails);
      if (ok && this.rowMail === rowMail) {
        this.closeRowMail();
        return;
      }
      rowMail.sending = false;
      btn.disabled = false;
      btn.textContent = 'Senden';
    },

    /**
     * Nachsenden. Der Code steht nie in der Mail, also muss er nicht rotiert werden. Den Link nimmt der Server
     * aus der DB; nur ein älterer Link-Zugang ohne gespeicherten Link bekommt vor dem Senden einen neuen.
     */
    async resend(shareId, emails) {
      const { entityType, entityId } = this.ctx;
      const plan = await shareApi.plan({ emails, entityType, entityId });
      if (!plan) {
        window.toastSystem?.error('Empfänger konnten nicht geprüft werden.');
        return false;
      }
      if (!plan.guest.length && !plan.listLink.length) {
        window.toastSystem?.warning(KEINE_ZUORDNUNG);
        return false;
      }
      const share = this.share(shareId);
      let link = this.links[shareId] || '';
      if (plan.guest.length && share?.zugangsart === 'link' && !share.link_abrufbar && !link) {
        link = await this.rotateLink(shareId, { leise: true });
        if (!link) return false;
      }
      const res = await shareApi.resend(shareId, { emails, token: tokenAusLink(link) || undefined, ...this.ctx.resendExtra });
      if (!res.ok) {
        window.toastSystem?.error(res.fehler || 'Mail fehlgeschlagen.');
        return false;
      }
      window.toastSystem?.success(share?.zugangsart === 'code' && plan.guest.length
        ? 'Link versendet. Den Code schickst du separat.'
        : 'Einladung versendet.');
      return true;
    },
  });
}
