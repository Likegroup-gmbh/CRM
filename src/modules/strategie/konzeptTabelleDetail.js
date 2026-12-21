// konzeptTabelleDetail.js
// Zustand der Konzept-Tabelle (Entwurf O4) am StrategieDetail: Feedback-Verlauf mit
// Realtime, gerade entschiedene Zeilen im Reiter Offen, Auswahl. Mixin wie installStrategieSpalten.

import { getStrategieFeedback } from './service/strategieFeedback.js';
import { aktiverStatusTab } from './konzeptStatusTabs.js';
import { destroyKonzeptAuswahl, leereKonzeptAuswahl } from './konzeptAuswahl.js';
import { updateItemRow } from './StrategieDetailRenderer.js';
import { cleanupKonzeptTabellenEvents } from './konzeptTabelleEvents.js';

function gruppiereFeedback(liste) {
  const map = new Map();
  liste.forEach((eintrag) => {
    const id = eintrag.strategie_item_id;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(eintrag);
  });
  return map;
}

export function installKonzeptTabelle(proto) {
  proto.updateItemRow = function updateItemRowMethode(itemId) {
    return updateItemRow(this, itemId);
  };

  proto.ladeKonzeptFeedback = async function ladeKonzeptFeedback() {
    this.feedbackByItem = gruppiereFeedback(await getStrategieFeedback(this.strategieId));
  };

  proto.feedbackHinzufuegen = function feedbackHinzufuegen(eintrag) {
    if (!eintrag?.strategie_item_id) return false;
    if (!this.feedbackByItem) this.feedbackByItem = new Map();
    const liste = this.feedbackByItem.get(eintrag.strategie_item_id) || [];
    if (liste.some((e) => e.id === eintrag.id)) return false;
    liste.push(eintrag);
    liste.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    this.feedbackByItem.set(eintrag.strategie_item_id, liste);
    return true;
  };

  proto.feedbackEntfernen = function feedbackEntfernen(feedbackId) {
    for (const [itemId, liste] of this.feedbackByItem || []) {
      const rest = liste.filter((e) => e.id !== feedbackId);
      if (rest.length !== liste.length) {
        this.feedbackByItem.set(itemId, rest);
        return itemId;
      }
    }
    return null;
  };

  /** updateItemRow lässt eine Zeile stehen, in der gerade jemand tippt; der nächste Render holt sie nach. */
  proto._feedbackZeileAktualisieren = function feedbackZeileAktualisieren(itemId) {
    if (itemId) this.updateItemRow(itemId);
  };

  proto.abonniereKonzeptFeedback = function abonniereKonzeptFeedback() {
    this.beendeKonzeptFeedback();
    if (!this.strategieId || !window.supabase?.channel) return;
    const filter = `strategie_id=eq.${this.strategieId}`;
    this._feedbackChannel = window.supabase
      .channel(`strategie-feedback-${this.strategieId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'strategie_item_feedback', filter },
        (payload) => {
          if (this.feedbackHinzufuegen(payload.new)) this._feedbackZeileAktualisieren(payload.new.strategie_item_id);
        })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'strategie_item_feedback' },
        (payload) => this._feedbackZeileAktualisieren(this.feedbackEntfernen(payload.old?.id)))
      .subscribe();
  };

  proto.beendeKonzeptFeedback = function beendeKonzeptFeedback() {
    if (!this._feedbackChannel) return;
    window.supabase?.removeChannel?.(this._feedbackChannel);
    this._feedbackChannel = null;
  };

  /** Im Reiter Offen bleibt eine gerade entschiedene Zeile stehen, bis der Reiter wechselt. */
  proto.merkeEntschieden = function merkeEntschieden(itemId) {
    if (aktiverStatusTab(this) !== 'offen') return;
    if (!this._entschiedenBehalten) this._entschiedenBehalten = new Set();
    this._entschiedenBehalten.add(itemId);
  };

  proto.leereAuswahl = function leereAuswahl() {
    leereKonzeptAuswahl(this);
  };

  /** Beim Wechsel auf ein anderes Konzept: Auswahl, Entwurf und offene Zustände verwerfen. */
  proto.bereiteKonzeptTabelle = function bereiteKonzeptTabelle(strategieId) {
    if (this._konzeptTabelleFuer === strategieId) return;
    this.destroyKonzeptTabelle();
    this._konzeptTabelleFuer = strategieId;
  };

  proto.destroyKonzeptTabelle = function destroyKonzeptTabelle() {
    this.beendeKonzeptFeedback();
    cleanupKonzeptTabellenEvents(this);
    destroyKonzeptAuswahl(this);
    this._konzeptTabelleFuer = null;
    this._entschiedenBehalten = new Set();
    this._offeneVarianten = new Set();
    this._offenesFeedback = new Set();
    this._feedbackEntwuerfe = new Map();
    this._neueVariante = null;
    this._zuletztAngelegt = null;
    this._schnell = null;
  };
}
