// videoTableZellenBinder.js
// Events der Zellen aus der neuen Kooperationstabelle (Produkt, Content-Format, Anzahl, Konzept,
// Upload & Feedback, Finale Content-Freigabe, Live-Link). Jede Aktion prüft selbst, ob sie
// zuständig ist; der VideoTableEventBinder bleibt für die bestehenden Felder zuständig.

import { produktKlick, produktAenderung } from './videoTableProduktAktionen.js';
import { formatKlick } from './videoTableFormatAktionen.js';
import { konzeptKlick, konzeptAenderung } from './videoTableKonzeptAktionen.js';
import { feedbackTaste } from './videoTableFeedbackAktion.js';
import { freigabeAenderung } from './videoTableFreigabeAktion.js';
import { liveLinkAenderung } from './videoTableLiveLinkAktion.js';

const KLICKS = [produktKlick, formatKlick, konzeptKlick];
const AENDERUNGEN = [produktAenderung, konzeptAenderung, freigabeAenderung, liveLinkAenderung];

export function bindKooperationsZellen(t, container, signal) {
  container.addEventListener('click', (e) => {
    KLICKS.some(fn => fn(t, e));
  }, { signal });
  container.addEventListener('change', (e) => {
    AENDERUNGEN.some(fn => fn(t, e));
  }, { signal });
  container.addEventListener('keydown', (e) => {
    feedbackTaste(t, e);
  }, { signal });
}
