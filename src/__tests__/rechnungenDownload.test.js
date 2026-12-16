import { afterEach, describe, expect, it } from 'vitest';
import { downloadPopoverHtml, MODUS, sammelDateiname } from '../modules/rechnungen-tab/rechnungenDownload.js';

const pdf = (n) => Array.from({ length: n }, (_, i) => ({ open_url: `u${i}`, file_name: `f${i}.pdf` }));

// Paper „Herunterladen · Varianten“: 5 Rechnungen, eine ohne Beleg, eine mit zwei PDFs
const ALLE = [
  { id: '1', rechnung_nr: 'RE-1', rechnung_pdfs: pdf(2) },
  { id: '2', rechnung_nr: 'RE-2', rechnung_pdfs: pdf(1) },
  { id: '3', rechnung_nr: 'RE-3', rechnung_pdfs: pdf(1) },
  { id: '4', rechnung_nr: 'RE-4', rechnung_pdfs: pdf(1) },
  { id: '5', rechnung_nr: 'RE-5', rechnung_pdfs: [] }
];

function zeige(quelle, zustand) {
  document.body.innerHTML = `<div>${downloadPopoverHtml(quelle, zustand)}</div>`;
  const zeilen = {};
  document.querySelectorAll('.rechnungen-download__zeile').forEach(z => {
    zeilen[z.querySelector('dt').textContent] = z.querySelector('dd').textContent.trim();
  });
  const knopf = document.querySelector('[data-rechnungen-download-start]');
  return {
    zeilen,
    fuss: document.querySelector('.rechnungen-download__datei').textContent,
    knopf: knopf.textContent.trim(),
    deaktiviert: knopf.disabled,
    hinweis: document.querySelector('.rechnungen-download__hinweis').textContent,
    modus: document.querySelector('[data-seg-opt][aria-checked="true"]').dataset.value
  };
}

const QUELLE = { umfang: 'Alle Rechnungen', rechnungen: ALLE, dateiname: sammelDateiname('Telekom Q4') };

describe('Popover Rechnungen herunterladen', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('1 · Einzeln, alle Rechnungen', () => {
    const v = zeige(QUELLE, { modus: MODUS.einzeln, laeuft: false });
    expect(v.zeilen).toMatchObject({ Umfang: 'Alle Rechnungen', Rechnungen: '5', 'Belege im Download': '5 PDF-Dateien', 'Ohne Beleg': '1 Rechnung' });
    expect(v.fuss).toBe('5 Dateien');
    expect(v.knopf).toBe('5 Dateien laden');
    expect(v.hinweis).toContain('einzeln heruntergeladen');
    expect(v.modus).toBe('einzeln');
  });

  it('2 · Gesammelt, alle Rechnungen', () => {
    const v = zeige(QUELLE, { modus: MODUS.gesammelt, laeuft: false });
    expect(v.fuss).toBe('Rechnungen – Telekom Q4.pdf');
    expect(v.knopf).toBe('PDF erstellen');
    expect(v.hinweis).toContain('zu einer PDF zusammengefügt');
    expect(v.modus).toBe('gesammelt');
    expect(v.deaktiviert).toBe(false);
  });

  it('3 · Gesammelt, Auswahl (2)', () => {
    const v = zeige({ umfang: 'Auswahl (2)', rechnungen: ALLE.slice(0, 2), dateiname: 'Rechnungen – Auswahl.pdf' }, { modus: MODUS.gesammelt, laeuft: false });
    expect(v.zeilen).toMatchObject({ Umfang: 'Auswahl (2)', Rechnungen: '2', 'Belege im Download': '3 PDF-Dateien', 'Ohne Beleg': '–' });
    expect(v.fuss).toBe('Rechnungen – Auswahl.pdf');
  });

  it('4 · Gesammelt läuft', () => {
    const v = zeige(QUELLE, { modus: MODUS.gesammelt, laeuft: true });
    expect(v.knopf).toBe('PDF wird erstellt …');
    expect(v.deaktiviert).toBe(true);
  });

  it('ohne Beleg lässt sich nichts starten', () => {
    const v = zeige({ umfang: 'Alle Rechnungen', rechnungen: [ALLE[4]], dateiname: 'x.pdf' }, { modus: MODUS.einzeln, laeuft: false });
    expect(v.deaktiviert).toBe(true);
  });

  it('Dateiname ohne verbotene Zeichen', () => {
    expect(sammelDateiname('Q4/Telekom: Mobil')).toBe('Rechnungen – Q4-Telekom- Mobil.pdf');
  });
});
