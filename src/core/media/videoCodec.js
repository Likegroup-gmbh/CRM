// videoCodec.js
// Erkennt H.264 bzw. HEVC/H.265 in MP4/MOV, ohne zu dekodieren: der Codec steht als FourCC
// im Sample-Description-Atom (stsd). moov liegt am Anfang (Faststart) oder am Ende der Datei,
// gelesen werden deshalb nur Kopf und Ende. Andere Container (WebM, MKV) liefern null.

const FENSTER = 4 * 1024 * 1024;
const HEVC = new Set(['hvc1', 'hev1', 'dvh1', 'dvhe']);
const H264 = new Set(['avc1', 'avc3']);
const STSD = [0x73, 0x74, 0x73, 0x64];

const fourcc = (bytes, i) => String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);

/** Formate aller stsd-Einträge: nach 'stsd' folgen Version/Flags, Anzahl, Größe, dann das FourCC. */
export function stsdFormate(bytes) {
  const formate = [];
  for (let i = 0; i < bytes.length - 20; i++) {
    if (bytes[i] !== STSD[0] || bytes[i + 1] !== STSD[1] || bytes[i + 2] !== STSD[2] || bytes[i + 3] !== STSD[3]) continue;
    formate.push(fourcc(bytes, i + 16));
  }
  return formate;
}

function puffer(blob) {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

async function lesen(file, start, ende) {
  return new Uint8Array(await puffer(file.slice(start, ende)));
}

/**
 * @param {File} file
 * @returns {Promise<'h264'|'hevc'|null>} null: nicht erkannt (kein MP4/MOV, Lesefehler)
 */
export async function videoCodecErkennen(file) {
  if (!file?.size || typeof file.slice !== 'function') return null;
  try {
    const teile = [await lesen(file, 0, Math.min(file.size, FENSTER))];
    if (file.size > FENSTER) teile.push(await lesen(file, Math.max(FENSTER, file.size - FENSTER), file.size));
    const formate = teile.flatMap(stsdFormate);
    if (formate.some(f => HEVC.has(f))) return 'hevc';
    if (formate.some(f => H264.has(f))) return 'h264';
    return null;
  } catch {
    return null;
  }
}
