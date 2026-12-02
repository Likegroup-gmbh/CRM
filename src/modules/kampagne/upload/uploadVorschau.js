// uploadVorschau.js
// Vorschaubilder im Upload-Drawer. Gewählte Dateien: Standbild und Maße lokal aus der Datei
// (Videos einzeln nacheinander, damit 10 große Dateien nicht gleichzeitig dekodiert werden).
// Vorhandene Dateien: Poster aus dem PosterCache, bei Stills sonst das Bild selbst.

import { getPoster } from '../../../core/media/PosterCache.js';
import { resolveStreamUrl } from '../../../core/media/mediaSrc.js';
import { lookupFor } from '../../../core/media/player/mediaIdentity.js';

const POSTER_BREITE = 360;
const TIMEOUT_MS = 15000;

const kannObjectUrl = () => typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

/** Standbild (Object URL), Dauer und Maße eines lokalen Videos; null, wenn der Browser es nicht lesen kann. */
export function videoAuslesen(file) {
  return new Promise((resolve) => {
    if (!kannObjectUrl()) { resolve(null); return; }
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    let fertig = false;
    const masse = () => ({ dauer: video.duration || null, breite: video.videoWidth || null, hoehe: video.videoHeight || null, poster: null });
    const ende = (ergebnis) => {
      if (fertig) return;
      fertig = true;
      clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      resolve(ergebnis);
    };
    const timer = setTimeout(() => ende(video.videoWidth ? masse() : null), TIMEOUT_MS);
    video.addEventListener('loadedmetadata', () => {
      video.currentTime = Math.min(0.5, (video.duration || 1) / 4);
    }, { once: true });
    video.addEventListener('seeked', () => {
      const m = masse();
      try {
        const w = Math.min(POSTER_BREITE, m.breite || POSTER_BREITE);
        const h = Math.round(w * ((m.hoehe || 16) / (m.breite || 9)));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(video, 0, 0, w, h);
        canvas.toBlob(blob => ende({ ...m, poster: blob ? URL.createObjectURL(blob) : null }), 'image/jpeg', 0.8);
      } catch {
        ende(m);
      }
    }, { once: true });
    video.addEventListener('error', () => ende(null), { once: true });
    video.src = url;
  });
}

/** Lokale Vorschau für Einträge der Warteschlange; `onFertig(eintrag)` nach jedem gelesenen Video. */
export function createLokaleVorschau(onFertig) {
  let kette = Promise.resolve();
  return {
    bild(eintrag) {
      if (kannObjectUrl()) eintrag.poster = URL.createObjectURL(eintrag.file);
    },
    video(eintrag) {
      kette = kette.then(async () => {
        if (eintrag.entfernt) return;
        const info = await videoAuslesen(eintrag.file);
        if (!info) return;
        if (eintrag.entfernt) {
          if (info.poster) URL.revokeObjectURL(info.poster);
          return;
        }
        Object.assign(eintrag, info);
        onFertig(eintrag);
      });
    },
  };
}

export function vorschauFreigeben(eintrag) {
  eintrag.entfernt = true;
  if (eintrag.poster?.startsWith?.('blob:')) URL.revokeObjectURL(eintrag.poster);
  eintrag.poster = null;
}

async function posterHolen(typ, asset) {
  const url = await getPoster({ type: typ, asset }).catch(() => null);
  if (url || typ !== 'still') return url;
  return resolveStreamUrl(lookupFor(asset, 'still')).catch(() => null);
}

function bildSetzen(el, url) {
  if (!url || el.querySelector('img')) return;
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.src = url;
  el.appendChild(img);
}

/** Poster vorhandener Dateien, über Neu-Renderings hinweg gemerkt. */
export function createPosterSpeicher() {
  const urls = new Map();
  const laufend = new Set();
  return {
    url: key => urls.get(key) || null,
    /** @param {HTMLElement} root @param {Map<string, { typ: string, asset: object }>} quellen */
    fuellen(root, quellen) {
      root?.querySelectorAll('[data-poster]').forEach((el) => {
        const key = el.dataset.poster;
        if (urls.has(key)) { bildSetzen(el, urls.get(key)); return; }
        const quelle = quellen.get(key);
        if (!quelle || laufend.has(key)) return;
        laufend.add(key);
        posterHolen(quelle.typ, quelle.asset).then((url) => {
          urls.set(key, url);
          laufend.delete(key);
          if (url) root.querySelectorAll(`[data-poster="${key}"]`).forEach(x => bildSetzen(x, url));
        });
      });
    },
  };
}
