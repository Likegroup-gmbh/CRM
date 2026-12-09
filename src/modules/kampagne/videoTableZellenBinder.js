// videoTableZellenBinder.js
// Events der Zellen aus der neuen Kooperationstabelle (Produkt, Content-Format, Anzahl, Konzept,
// Upload & Feedback, Finale Content-Freigabe, Live-Link). Jede Aktion prüft selbst, ob sie
// zuständig ist; der VideoTableEventBinder bleibt für die bestehenden Felder zuständig.

import { produktKlick, produktAenderung } from './videoTableProduktAktionen.js';
import { anzahlKlick, formatAuswahl } from './videoTableFormatAktionen.js';
import { konzeptKlick, konzeptAenderung } from './videoTableKonzeptAktionen.js';
import { feedbackTaste, feedbackVerlassen } from './videoTableFeedbackAktion.js';
import { freigabeAenderung } from './videoTableFreigabeAktion.js';
import { liveLinkAenderung, liveLinkKlick, liveLinkVerlassen } from './videoTableLiveLinkAktion.js';

const KLICKS = [produktKlick, anzahlKlick, konzeptKlick, liveLinkKlick];
const AENDERUNGEN = [produktAenderung, konzeptAenderung, freigabeAenderung, liveLinkAenderung];

export function bindKooperationsZellen(t, container, signal) {
  container.addEventListener('click', (e) => {
    KLICKS.some(fn => fn(t, e));
  }, { signal });
  container.addEventListener('change', (e) => {
    AENDERUNGEN.some(fn => fn(t, e));
  }, { signal });
  container.addEventListener('keydown', (e) => {
    if (!liveLinkVerlassen(e)) feedbackTaste(t, e);
  }, { signal });
  container.addEventListener('focusout', (e) => {
    if (!liveLinkVerlassen(e)) feedbackVerlassen(t, e);
  }, { signal });
  document.addEventListener('table-select-change', (e) => {
    formatAuswahl(t, container, e);
  }, { signal });
}
