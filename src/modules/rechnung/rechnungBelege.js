// rechnungBelege.js
// Belege (PDF, Bild) von Creator-Rechnungen herunterladen: einzeln nacheinander oder
// gesammelt in einer PDF. Geteilt von der Rechnungsliste und dem Tab „Rechnungen“.
// Die Rechte prüft der Aufrufer, hier wird nur geholt und gespeichert.

import { resolveDocumentUrl } from '../../core/DocumentUrlHelper.js';

const A4 = { breite: 595.28, hoehe: 841.89 };
const BILD_RAND = 24;
const PAUSE_MS = 500;
const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

const warte = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function belegeEinerRechnung(r) {
  const nr = r.rechnung_nr || r.id;
  if (r.rechnung_pdfs?.length) {
    return r.rechnung_pdfs
      .filter(p => p.open_url || p.file_url)
      .map(p => ({ url: p.open_url || p.file_url, name: p.file_name || `Rechnung_${nr}.pdf`, rechnungId: r.id }));
  }
  return r.pdf_url ? [{ url: r.pdf_url, name: `Rechnung_${nr}.pdf`, rechnungId: r.id }] : [];
}

/**
 * Alle Belege der Rechnungen, nach Rechnungsname sortiert (RE-2026-9 vor RE-2026-10).
 * @returns {{ belege: Array<{ url: string, name: string, rechnungId: string }>, ohneBeleg: Array }}
 */
export function belegeVon(rechnungen) {
  const sortiert = [...(rechnungen || [])].sort((a, b) => collator.compare(String(a.rechnung_nr || ''), String(b.rechnung_nr || '')));
  const belege = [];
  const ohneBeleg = [];
  for (const r of sortiert) {
    const eigene = belegeEinerRechnung(r);
    if (eigene.length) belege.push(...eigene);
    else ohneBeleg.push(r);
  }
  return { belege, ohneBeleg };
}

export function speichereBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

async function holeBlob(beleg) {
  const response = await fetch(await resolveDocumentUrl(beleg.url));
  if (!response.ok) throw new Error(`Fehler beim Laden von ${beleg.name}`);
  return response.blob();
}

/**
 * Jede Datei einzeln, mit Pause dazwischen (Browser blocken sonst Mehrfach-Downloads).
 * @returns {Promise<{ geladen: number, fehler: number }>}
 */
export async function ladeEinzeln(belege, { holen = holeBlob, speichern = speichereBlob, pause = PAUSE_MS } = {}) {
  let geladen = 0;
  let fehler = 0;
  for (let i = 0; i < belege.length; i++) {
    const beleg = belege[i];
    try {
      speichern(await holen(beleg), beleg.name);
      geladen++;
    } catch (error) {
      fehler++;
      console.error(`❌ Fehler beim Download von ${beleg.name}:`, error);
    }
    if (i < belege.length - 1 && pause > 0) await warte(pause);
  }
  return { geladen, fehler };
}

function dateiArt(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'pdf';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  return null;
}

async function bildSeite(ziel, bytes, art) {
  const bild = art === 'png' ? await ziel.embedPng(bytes) : await ziel.embedJpg(bytes);
  const platz = { breite: A4.breite - 2 * BILD_RAND, hoehe: A4.hoehe - 2 * BILD_RAND };
  const faktor = Math.min(platz.breite / bild.width, platz.hoehe / bild.height, 1);
  const breite = bild.width * faktor;
  const hoehe = bild.height * faktor;
  const seite = ziel.addPage([A4.breite, A4.hoehe]);
  seite.drawImage(bild, { x: (A4.breite - breite) / 2, y: (A4.hoehe - hoehe) / 2, width: breite, height: hoehe });
}

async function anhaengen(ziel, PDFDocument, bytes) {
  const art = dateiArt(bytes);
  if (art === 'pdf') {
    const quelle = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const seiten = await ziel.copyPages(quelle, quelle.getPageIndices());
    seiten.forEach(seite => ziel.addPage(seite));
    return;
  }
  if (art === 'png' || art === 'jpg') {
    await bildSeite(ziel, bytes, art);
    return;
  }
  throw new Error('Dateiformat wird nicht unterstützt');
}

async function holeBytes(beleg, holen) {
  const blob = await holen(beleg);
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Alle Belege in einer PDF, in der Reihenfolge von `belege`. Nicht lesbare Dateien werden
 * übersprungen und gezählt. Ohne eine lesbare Datei wird nichts gespeichert.
 * @returns {Promise<{ aufgenommen: number, uebersprungen: number, seiten: number, bytes: Uint8Array|null }>}
 */
export async function sammelPdf(belege, dateiname, { holen = holeBlob, speichern = speichereBlob } = {}) {
  const { PDFDocument } = await import('pdf-lib');
  const ziel = await PDFDocument.create();
  ziel.setTitle(dateiname.replace(/\.pdf$/i, ''));
  let aufgenommen = 0;
  let uebersprungen = 0;
  for (const beleg of belege) {
    try {
      await anhaengen(ziel, PDFDocument, await holeBytes(beleg, holen));
      aufgenommen++;
    } catch (error) {
      uebersprungen++;
      console.warn(`⚠️ Beleg übersprungen (${beleg.name}):`, error?.message || error);
    }
  }
  if (!aufgenommen) return { aufgenommen, uebersprungen, seiten: 0, bytes: null };
  const bytes = await ziel.save();
  speichern(new Blob([bytes], { type: 'application/pdf' }), dateiname);
  return { aufgenommen, uebersprungen, seiten: ziel.getPageCount(), bytes };
}
