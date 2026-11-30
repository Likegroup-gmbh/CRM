// videoTableFreigabeUi.js
// Was die Kooperationstabelle nach einer geänderten Freigabe nachzieht: Zeilen-Optik, Store,
// Reiter-Zähler und, wenn Reiter oder Sortierung davon abhängen, ein verzögertes Neuzeichnen.

const REFILTER_MS = 600;

function spaeterNeuFiltern(t) {
  clearTimeout(t._refilterTimer);
  t._refilterTimer = setTimeout(() => t.refilter(), REFILTER_MS);
}

/** Lokaler Stand vor dem Speichern (optimistisch). */
export function freigabeLokal(t, videoId, an) {
  t.toggleVideoRowApproval(videoId, an);
  if (t.store) t.store.updateVideo(videoId, { freigabe: an });
  t.updateTabCounts();
}

/** Nach dem Speichern: Reiter "offen"/"abgeschlossen" oder Video-Sortierung neu anwenden. */
export function freigabeNachziehen(t, koopId) {
  if (t.activeFilterTab !== 'alle' && koopId) {
    const allApproved = t.areAllVideosApproved(koopId);
    const sichtbar = t.activeFilterTab === 'offen' ? !allApproved : allApproved;
    if (!sichtbar) {
      spaeterNeuFiltern(t);
      return;
    }
  }
  if (t._isVideoBasedSortActive()) spaeterNeuFiltern(t);
}
