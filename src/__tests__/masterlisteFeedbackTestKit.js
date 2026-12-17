// Gemeinsame Fakes für die Tests zum Kundenfeedback der Masterliste.

import { MasterlisteFeedbackStore } from '../modules/creator/masterlisteFeedbackStore.js';

export const ROLLEN = ['canEdit', 'isKunde', 'isGast', 'isGastReadonly', 'currentUser', 'guestShare', 'confirmationModal', 'toastSystem', 'supabase'];

/** Rolle des Betrachters: team (mit Bearbeitungsrecht), lesen (Team ohne Recht), kunde, gast, gastLesen. */
export function setzeRolle(art, { userId = 'u1', name = 'Anna Team' } = {}) {
  window.currentUser = { id: userId, name };
  window.canEdit = (entity) => art === 'team' && entity === 'creator-lists';
  window.isKunde = () => art === 'kunde' || art === 'gast' || art === 'gastLesen';
  window.isGast = () => art === 'gast' || art === 'gastLesen';
  window.isGastReadonly = () => art === 'gastLesen';
  window.guestShare = art === 'gast' || art === 'gastLesen'
    ? { entityType: 'creator_list', rechte: art === 'gast' ? 'feedback' : 'ansehen' }
    : undefined;
}

export function aufraeumen() {
  for (const key of ROLLEN) delete window[key];
  document.body.innerHTML = '';
}

/** nr bestimmt ID, Text und Zeitpunkt (je größer, desto später). */
export function eintrag(nr, memberId, extra = {}) {
  return {
    id: `f${nr}`,
    list_member_id: memberId,
    list_id: 'liste-1',
    author_id: 'u2',
    author_name: 'Kai Kunde',
    ist_kunde: true,
    text: `Text ${nr}`,
    created_at: `2026-12-${String(10 + nr).padStart(2, '0')}T10:00:00Z`,
    ...extra
  };
}

export function storeMit(...eintraege) {
  const store = new MasterlisteFeedbackStore();
  store.setze(eintraege);
  return store;
}

/** Supabase-Fake: merkt sich Aufrufe, antwortet je Tabelle mit dem vorgegebenen Ergebnis. */
export function fakeSupabase(ergebnis = { data: [], error: null }) {
  const aufrufe = [];
  const kette = (art) => {
    const k = {
      select: (spalten) => { aufrufe.push([art, 'select', spalten]); return k; },
      eq: (spalte, wert) => { aufrufe.push([art, 'eq', spalte, wert]); return k; },
      order: (spalte, optionen) => { aufrufe.push([art, 'order', spalte, optionen]); return Promise.resolve(ergebnis); },
      insert: (zeile) => { aufrufe.push([art, 'insert', zeile]); return k; },
      single: () => Promise.resolve(ergebnis),
      then: (ok, fehler) => Promise.resolve(ergebnis).then(ok, fehler)
    };
    return k;
  };
  return { aufrufe, from: (tabelle) => kette(tabelle) };
}
