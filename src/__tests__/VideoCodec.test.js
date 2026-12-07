import { describe, it, expect } from 'vitest';
import { stsdFormate, videoCodecErkennen } from '../core/media/videoCodec.js';
import { naechstesFormat, groesseText } from '../modules/kampagne/upload/uploadFormat.js';

/** Minimales stsd-Atom: Größe, 'stsd', Version/Flags, Anzahl, Eintragsgröße, FourCC, Füllbytes. */
function stsd(fourcc) {
  const kopf = [0, 0, 0, 40, ...'stsd'].map(c => (typeof c === 'string' ? c.charCodeAt(0) : c));
  const eintrag = [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 24, ...[...fourcc].map(c => c.charCodeAt(0))];
  return [...kopf, ...eintrag, ...new Array(16).fill(0)];
}

const datei = (...teile) => new File([new Uint8Array(teile.flat())], 'clip.mp4', { type: 'video/mp4' });

describe('videoCodec', () => {
  it('liest die FourCCs aller stsd-Einträge', () => {
    expect(stsdFormate(new Uint8Array([...stsd('avc1'), ...stsd('mp4a')]))).toEqual(['avc1', 'mp4a']);
  });

  it('erkennt H.264 und HEVC, HEVC gewinnt bei gemischten Spuren', async () => {
    expect(await videoCodecErkennen(datei(stsd('avc1'), stsd('mp4a')))).toBe('h264');
    expect(await videoCodecErkennen(datei(stsd('hvc1')))).toBe('hevc');
    expect(await videoCodecErkennen(datei(stsd('hev1'), stsd('avc1')))).toBe('hevc');
  });

  it('liefert null ohne stsd (WebM, leere Datei)', async () => {
    expect(await videoCodecErkennen(datei([1, 2, 3, 4]))).toBeNull();
    expect(await videoCodecErkennen(new File([], 'leer.mp4'))).toBeNull();
  });
});

describe('uploadFormat', () => {
  it('ordnet Video-Maße dem nächsten Finale-Format zu', () => {
    expect(naechstesFormat(1080, 1920)).toBe('9:16');
    expect(naechstesFormat(1080, 1350)).toBe('4:5');
    expect(naechstesFormat(1080, 1080)).toBe('1:1');
    expect(naechstesFormat(null, 1920)).toBeNull();
  });

  it('formatiert Größen mit deutschem Komma', () => {
    expect(groesseText(305.6 * 1024 * 1024)).toBe('306 MB');
    expect(groesseText(12.34 * 1024 * 1024)).toBe('12,3 MB');
    expect(groesseText(1.5 * 1024 * 1024 * 1024)).toBe('1,5 GB');
  });
});
