// zipDownload.js
// Mehrere Dateien als ein ZIP, komplett im Browser (client-zip, ohne Kompression: Videos sind schon
// komprimiert). Jede Download-URL wird erst direkt vor ihrer Datei geholt, weil die SharePoint-Links nach
// etwa einer Stunde ablaufen. Bis GROSS_BYTES entsteht das ZIP als Blob und lädt ohne Dialog herunter.
// Darüber streamt es per showSaveFilePicker direkt auf die Platte (Chrome/Edge), damit der Tab nicht am
// Arbeitsspeicher scheitert; ohne die API bleibt es beim Blob.

import { downloadZip } from 'client-zip';

export const GROSS_BYTES = 2 * 1024 ** 3;

const UNERLAUBT = /[\\:*?"<>|]+/g;

/** Ein Pfadsegment ohne Zeichen, die Windows oder macOS im ZIP stören. */
export function zipSegment(text, fallback = 'Datei') {
  const s = String(text ?? '').replace(UNERLAUBT, '_').replace(/\//g, '-').replace(/\s+/g, ' ').trim();
  return s || fallback;
}

/** Doppelte Pfade bekommen "_2", "_3" vor der Endung. */
export function eindeutigePfade(pfade) {
  const gesehen = new Map();
  return pfade.map((pfad) => {
    const n = (gesehen.get(pfad) || 0) + 1;
    gesehen.set(pfad, n);
    if (n === 1) return pfad;
    const dot = pfad.lastIndexOf('.');
    const slash = pfad.lastIndexOf('/');
    return dot > slash ? `${pfad.slice(0, dot)}_${n}${pfad.slice(dot)}` : `${pfad}_${n}`;
  });
}

async function* eingaben(dateien, pfade, { onFortschritt, signal, fehler }) {
  for (let i = 0; i < dateien.length; i++) {
    if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    onFortschritt?.(i, dateien.length);
    try {
      const url = await dateien[i].holeUrl();
      if (!url) throw new Error('Keine URL');
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      yield { name: pfade[i], input: res, lastModified: dateien[i].lastModified || new Date() };
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      console.warn('zipDownload: Datei übersprungen', pfade[i], err);
      fehler.push(pfade[i]);
    }
  }
  onFortschritt?.(dateien.length, dateien.length);
}

function blobSpeichern(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Großes ZIP: Speicherort wählen lassen. Braucht die Nutzeraktivierung des Klicks; ist sie verbraucht
 * (SecurityError), bleibt es beim Blob. Abbrechen im Dialog bricht den Download ab.
 */
async function zielWaehlen(name) {
  try {
    return await window.showSaveFilePicker({
      suggestedName: name,
      types: [{ description: 'ZIP-Archiv', accept: { 'application/zip': ['.zip'] } }]
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    console.warn('zipDownload: Speicherdialog nicht möglich, lade als Blob', err);
    return null;
  }
}

/**
 * @param {Array<{ pfad: string, holeUrl: () => Promise<string|null>, groesse?: number, lastModified?: Date }>} dateien
 * @param {string} zipName z. B. "Kampagne_Creator.zip"
 * @param {{ onFortschritt?: (fertig: number, gesamt: number) => void, signal?: AbortSignal }} [opts]
 * @returns {Promise<{ anzahl: number, fehler: string[], abgebrochen: boolean }>}
 */
export async function zipHerunterladen(dateien, zipName, { onFortschritt, signal } = {}) {
  const fehler = [];
  if (!dateien.length) return { anzahl: 0, fehler, abgebrochen: false };
  const groesse = dateien.reduce((sum, d) => sum + (Number(d.groesse) || 0), 0);
  const gross = groesse >= GROSS_BYTES && typeof window.showSaveFilePicker === 'function';
  let ziel = null;
  try {
    if (gross) ziel = await zielWaehlen(zipName);
    const pfade = eindeutigePfade(dateien.map(d => d.pfad));
    const body = downloadZip(eingaben(dateien, pfade, { onFortschritt, signal, fehler }), { buffersAreUTF8: true }).body;
    if (ziel) {
      await body.pipeTo(await ziel.createWritable(), { signal });
    } else {
      const blob = await new Response(body).blob();
      if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
      if (fehler.length < dateien.length) blobSpeichern(blob, zipName);
    }
  } catch (err) {
    if (err?.name === 'AbortError') return { anzahl: 0, fehler, abgebrochen: true };
    throw err;
  }
  return { anzahl: dateien.length - fehler.length, fehler, abgebrochen: false };
}
