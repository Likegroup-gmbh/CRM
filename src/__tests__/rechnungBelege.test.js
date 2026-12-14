import { describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { belegeVon, ladeEinzeln, sammelPdf } from '../modules/rechnung/rechnungBelege.js';

// 1×1-PNG
const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));

async function pdfMitSeiten(n) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([200, 200]);
  return doc.save();
}

const blobAus = (bytes) => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });

const RECHNUNGEN = [
  { id: 'a', rechnung_nr: 'RE-2026-10', rechnung_pdfs: [{ open_url: 'u/a1', file_name: 'a1.pdf' }, { open_url: 'u/a2', file_name: 'a2.pdf' }] },
  { id: 'b', rechnung_nr: 'RE-2026-9', pdf_url: 'u/b' },
  { id: 'c', rechnung_nr: 'RE-2026-11', rechnung_pdfs: [] }
];

describe('Belege der Rechnungen', () => {
  it('sortiert nach Rechnungsname mit Zahlen und überspringt Rechnungen ohne Beleg', () => {
    const { belege, ohneBeleg } = belegeVon(RECHNUNGEN);
    expect(belege.map(b => b.name)).toEqual(['Rechnung_RE-2026-9.pdf', 'a1.pdf', 'a2.pdf']);
    expect(ohneBeleg.map(r => r.id)).toEqual(['c']);
  });

  it('eine Auswahl von 2 Rechnungen kann 3 Dateien ergeben', () => {
    expect(belegeVon(RECHNUNGEN.slice(0, 2)).belege).toHaveLength(3);
  });

  it('lädt einzeln nacheinander und zählt Fehler', async () => {
    const gespeichert = [];
    const holen = vi.fn(async (b) => {
      if (b.name === 'a2.pdf') throw new Error('404');
      return new Blob(['x']);
    });
    const ergebnis = await ladeEinzeln(belegeVon(RECHNUNGEN).belege, { holen, speichern: (_blob, name) => gespeichert.push(name), pause: 0 });
    expect(ergebnis).toEqual({ geladen: 2, fehler: 1 });
    expect(gespeichert).toEqual(['Rechnung_RE-2026-9.pdf', 'a1.pdf']);
  });

  it('fügt PDFs und Bilder zu einer PDF zusammen und überspringt kaputte Dateien', async () => {
    const dateien = {
      eins: await pdfMitSeiten(2),
      zwei: await pdfMitSeiten(1),
      bild: PNG,
      kaputt: new TextEncoder().encode('kein pdf')
    };
    const belege = Object.keys(dateien).map(name => ({ url: name, name }));
    const speichern = vi.fn();
    const ergebnis = await sammelPdf(belege, 'Rechnungen – Test.pdf', {
      holen: async (b) => blobAus(dateien[b.url]),
      speichern
    });
    expect(ergebnis).toMatchObject({ aufgenommen: 3, uebersprungen: 1, seiten: 4 });
    expect(speichern).toHaveBeenCalledTimes(1);
    expect(speichern.mock.calls[0][1]).toBe('Rechnungen – Test.pdf');
    const geladen = await PDFDocument.load(ergebnis.bytes);
    expect(geladen.getPageCount()).toBe(4);
  });

  it('speichert nichts, wenn kein Beleg lesbar ist', async () => {
    const speichern = vi.fn();
    const ergebnis = await sammelPdf([{ url: 'x', name: 'x' }], 'leer.pdf', {
      holen: async () => blobAus(new TextEncoder().encode('nope')),
      speichern
    });
    expect(ergebnis.aufgenommen).toBe(0);
    expect(speichern).not.toHaveBeenCalled();
  });
});
