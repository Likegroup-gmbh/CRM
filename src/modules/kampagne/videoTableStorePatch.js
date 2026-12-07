// videoTableStorePatch.js
// Lokale Änderungen der Kooperationstabelle in Store oder Tabellen-Fallback schreiben,
// eigene Schreibvorgänge für den Realtime-Handler markieren.

export function markiereEigeneAenderung(t, id) {
  if (!id) return;
  if (!t._pendingOwnUpdates) t._pendingOwnUpdates = new Map();
  t._pendingOwnUpdates.set(id, Date.now());
}

export function findeVideo(t, videoId) {
  for (const [koopId, list] of Object.entries(t.videos || {})) {
    const video = (list || []).find(v => v.id === videoId);
    if (video) return { koopId, video };
  }
  return null;
}

export function patchVideo(t, videoId, patch) {
  if (t.store) return t.store.updateVideo(videoId, patch);
  const treffer = findeVideo(t, videoId);
  if (treffer) Object.assign(treffer.video, patch);
  return treffer?.video || null;
}

export function videoHinzufuegen(t, koopId, video) {
  const neu = { ...video, currentAsset: null, file_url: video.asset_url || null };
  if (t.store) {
    t.store.addVideo(koopId, neu);
  } else {
    if (!t.videos[koopId]) t.videos[koopId] = [];
    t.videos[koopId].push(neu);
  }
}

export function videoEntfernen(t, koopId, videoId) {
  const list = t.videos?.[koopId];
  if (!list) return;
  const rest = list.filter(v => v.id !== videoId);
  if (t.store) {
    t.store.videos[koopId] = rest;
    t.store.emit?.('videos-changed', { koopId });
  } else {
    t.videos[koopId] = rest;
  }
}

export function patchKooperation(t, koopId, patch) {
  if (t.store) return t.store.updateKooperation(koopId, patch);
  const koop = t.kooperationen.find(k => k.id === koopId);
  if (koop) Object.assign(koop, patch);
  return koop || null;
}
