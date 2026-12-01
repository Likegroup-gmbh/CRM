import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GROSS_BYTES, eindeutigePfade, zipHerunterladen, zipSegment } from '../core/media/zipDownload.js';

const datei = (pfad, inhalt, log, o = {}) => ({
  pfad,
  groesse: o.groesse ?? inhalt?.length ?? 0,
  holeUrl: async () => {
    log.push(`url:${pfad}`);
    return inhalt == null ? null : `https://dl.test/${encodeURIComponent(pfad)}`;
  }
});

let log;
let gespeichert;

beforeEach(() => {
  log = [];
  gespeichert = [];
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    log.push(`fetch:${decodeURIComponent(url.split('/').pop())}`);
    return new Response(`inhalt von ${url}`);
  }));
  URL.createObjectURL = vi.fn((blob) => { gespeichert.push(blob); return 'blob:zip'; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { log.push(`download:${this.download}`); });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete window.showSaveFilePicker;
});

// jsdom-Blob kennt arrayBuffer() nicht
const zipText = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(new TextDecoder().decode(new Uint8Array(r.result)));
  r.onerror = reject;
  r.readAsArrayBuffer(blob);
});

describe('zipSegment / eindeutigePfade', () => {
  it('entfernt Zeichen, die Windows/macOS im ZIP stören; leer wird zum Fallback', () => {
    expect(zipSegment('Anna: "Final" 9/16?')).toBe('Anna_ _Final_ 9-16_');
    expect(zipSegment('  ', 'Creator')).toBe('Creator');
    expect(zipSegment(null)).toBe('Datei');
  });

  it('doppelte Pfade bekommen _2, _3 vor der Endung', () => {
    expect(eindeutigePfade(['a/x.mp4', 'a/x.mp4', 'a/x.mp4', 'a/y', 'a/y'])).toEqual(['a/x.mp4', 'a/x_2.mp4', 'a/x_3.mp4', 'a/y', 'a/y_2']);
  });
});

describe('zipHerunterladen', () => {
  it('holt jede URL erst direkt vor ihrer Datei, überspringt Fehler und lädt ohne Dialog', async () => {
    const fortschritt = [];
    const res = await zipHerunterladen([
      datei('Anna/Video_1/a.mp4', 'aaa', log),
      datei('Anna/Video_2/b.mp4', null, log),
      datei('Anna/Video_1/a.mp4', 'ccc', log)
    ], 'Kampagne.zip', { onFortschritt: (f, g) => fortschritt.push(`${f}/${g}`) });

    expect(res).toEqual({ anzahl: 2, fehler: ['Anna/Video_2/b.mp4'], abgebrochen: false });
    expect(log).toEqual([
      'url:Anna/Video_1/a.mp4', 'fetch:Anna/Video_1/a.mp4',
      'url:Anna/Video_2/b.mp4',
      'url:Anna/Video_1/a.mp4', 'fetch:Anna/Video_1/a.mp4',
      'download:Kampagne.zip'
    ]);
    expect(fortschritt).toEqual(['0/3', '1/3', '2/3', '3/3']);
    const text = await zipText(gespeichert[0]);
    expect(text).toContain('Anna/Video_1/a.mp4');
    expect(text).toContain('Anna/Video_1/a_2.mp4');
    expect(text).not.toContain('b.mp4');
  });

  it('keine Datei ladbar: kein Download', async () => {
    const res = await zipHerunterladen([datei('x.mp4', null, log)], 'x.zip');
    expect(res).toMatchObject({ anzahl: 0, fehler: ['x.mp4'] });
    expect(log).not.toContain('download:x.zip');
  });

  it('Abbrechen über das Signal: kein Download, abgebrochen', async () => {
    const ctrl = new AbortController();
    const res = await zipHerunterladen([datei('a.mp4', 'a', log), datei('b.mp4', 'b', log)], 'x.zip', {
      signal: ctrl.signal,
      onFortschritt: (f) => { if (f === 1) ctrl.abort(); }
    });
    expect(res.abgebrochen).toBe(true);
    expect(log.some(l => l.startsWith('download:'))).toBe(false);
  });

  it(`ab ${GROSS_BYTES} Bytes streamt es per Speicherdialog auf die Platte`, async () => {
    const chunks = [];
    window.showSaveFilePicker = vi.fn(async () => ({
      createWritable: async () => new WritableStream({ write(c) { chunks.push(c); } })
    }));
    const res = await zipHerunterladen([datei('gross.mp4', 'g', log, { groesse: GROSS_BYTES })], 'gross.zip');
    expect(res).toMatchObject({ anzahl: 1, abgebrochen: false });
    expect(window.showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: 'gross.zip' }));
    expect(chunks.length).toBeGreaterThan(0);
    expect(gespeichert).toHaveLength(0);
  });

  it('Speicherdialog ohne Nutzeraktivierung: Blob; im Dialog abgebrochen: abgebrochen', async () => {
    window.showSaveFilePicker = vi.fn(async () => { throw new DOMException('kein Klick', 'SecurityError'); });
    const res = await zipHerunterladen([datei('gross.mp4', 'g', log, { groesse: GROSS_BYTES })], 'gross.zip');
    expect(res.anzahl).toBe(1);
    expect(gespeichert).toHaveLength(1);

    window.showSaveFilePicker = vi.fn(async () => { throw new DOMException('abgebrochen', 'AbortError'); });
    const res2 = await zipHerunterladen([datei('gross.mp4', 'g', log, { groesse: GROSS_BYTES })], 'gross.zip');
    expect(res2.abgebrochen).toBe(true);
  });
});
