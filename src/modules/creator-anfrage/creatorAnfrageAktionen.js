// Aktionen des Creator-Anfrage-Drawers: Mail inline nachtragen, Vorlagen speichern und
// Senden über creator-anfrage-send. Als Mixin auf CreatorAnfrageDrawer.prototype.

import { authorizedFetch } from '../../core/auth/getAccessToken.js';
import { MODUS_ANFRAGE, zaehle } from './creatorAnfrageEmpfaenger.js';

const MAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TYP_LABEL = { creator: 'An Creator', management: 'An Management' };

export function installAnfrageAktionen(proto) {
  proto._speichereMail = async function _speichereMail(input) {
    const email = input.value.trim();
    if (!email) return;
    if (!MAIL_RE.test(email)) {
      this._feedback('Die Mail sieht nicht gültig aus.', true);
      return;
    }
    const itemId = input.dataset.mailFuer;
    const anManagement = input.dataset.mailZiel === 'management';
    const id = anManagement ? input.dataset.managementId : itemId;
    const { error } = await this.db
      .from(anManagement ? 'management' : 'creator_auswahl_items')
      .update({ email })
      .eq('id', id);
    if (error) {
      console.error('Mail speichern fehlgeschlagen:', error);
      this._feedback('Mail konnte nicht gespeichert werden.', true);
      return;
    }
    if (anManagement) this.daten.ctx.managements[id].email = email;
    else this.daten.items.find((item) => item.id === itemId).email = email;
    const neu = this._zeilen().filter((z) => (anManagement ? z.ziel.managementId === id : z.id === itemId));
    neu.forEach((z) => this._set.add(z.id));
    this._feedback(`Mail gespeichert, ${neu.map((z) => z.name).join(', ')} ausgewählt.`);
    this._nachAuswahl();
  };

  proto._vorlageAktion = async function _vorlageAktion(action) {
    const { modus, textTyp: typ } = this;
    try {
      if (action === 'vorlage-neu-toggle') {
        this.texte.neuOffen = !this.texte.neuOffen;
        this.panel.querySelector('[data-vorlage-neu]').hidden = !this.texte.neuOffen;
        if (this.texte.neuOffen) this.panel.querySelector('[data-vorlage-name]')?.focus();
        return;
      }
      if (action === 'vorlage-speichern') {
        await this.texte.speichern(modus, typ);
        window.toastSystem?.show('Vorlage gespeichert', 'success');
      } else if (action === 'vorlage-neu-speichern') {
        await this.texte.alsNeue(modus, typ, {
          name: this.panel.querySelector('[data-vorlage-name]')?.value || '',
          geteilt: this.panel.querySelector('[data-vorlage-geteilt]')?.checked,
        });
        this.texte.neuOffen = false;
        window.toastSystem?.show('Vorlage angelegt', 'success');
      } else if (action === 'vorlage-standard') {
        this.texte.alsStandard(modus, typ);
        window.toastSystem?.show('Wird beim nächsten Mal vorbelegt', 'success');
      }
      this._paintTexte();
    } catch (err) {
      console.error('Vorlage:', err);
      window.toastSystem?.show(err.message || 'Vorlage konnte nicht gespeichert werden', 'error');
    }
  };

  proto._payload = function _payload(zahl) {
    const texte = {};
    for (const typ of ['creator', 'management']) {
      if (!zahl[typ]) continue;
      const { betreff, body, vorlageId } = this.texte.text(this.modus, typ);
      texte[typ] = { betreff, body, vorlageId };
    }
    return {
      castingId: this.liste.id,
      art: this.modus,
      eintraege: zahl.mails.flatMap((mail) => mail.items.map((row) => row.id)),
      wahl: this.modus === MODUS_ANFRAGE ? this.wahl : {},
      texte,
    };
  };

  proto._send = async function _send() {
    if (this.sending || !this.panel) return;
    const zahl = zaehle(this._zeilen(), this._set);
    if (!zahl.mails.length) return;
    for (const typ of ['creator', 'management']) {
      const text = this.texte.text(this.modus, typ);
      if (zahl[typ] && (!text.betreff.trim() || !text.body.trim())) {
        this.textTyp = typ;
        this._paintTexte();
        this._feedback(`Betreff und Text für „${TYP_LABEL[typ]}“ fehlen.`, true);
        return;
      }
    }

    this.sending = true;
    this._feedback('');
    this._paintSumme();
    let fertig = false;
    try {
      const response = await authorizedFetch('/.netlify/functions/creator-anfrage-send', {
        method: 'POST',
        body: JSON.stringify(this._payload(zahl)),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Senden fehlgeschlagen (HTTP ${response.status})`);
      const parts = [`${result.sent} gesendet`];
      if (result.failed) parts.push(`${result.failed} fehlgeschlagen`);
      const detail = (result.errors || [])
        .map((row) => [row.name || row.email, row.error].filter(Boolean).join(': '))
        .filter(Boolean)
        .join(' · ');
      window.toastSystem?.show(`Creator-Anfrage: ${parts.join(', ')}`, result.failed ? 'warning' : 'success');
      this.onSent?.(result);
      if (!result.failed) {
        fertig = true;
        setTimeout(() => this.close(), 900);
        return;
      }
      this._feedback(detail, true);
      await this._laden();
      this._paint();
    } catch (err) {
      this._feedback(err.message || 'Senden fehlgeschlagen', true);
      window.toastSystem?.show(err.message || 'Senden fehlgeschlagen', 'error');
    } finally {
      if (!fertig) {
        this.sending = false;
        this._paintSumme();
      }
    }
  };
}
