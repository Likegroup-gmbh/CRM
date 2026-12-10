// Wer welche PDF-Vorlage drucken darf (report-pdf-background prüft die Rolle des Aufrufers, ADR 0096).

import { describe, expect, it } from 'vitest';
import { darfVorlageDrucken, pdfVorlage } from '../modules/report-pdf/pdfVorlagen.js';

describe('darfVorlageDrucken', () => {
  it('Report-PDF: Team und Kunden', () => {
    const report = pdfVorlage('report');
    ['admin', 'mitarbeiter', 'kunde', 'kunde_editor'].forEach(rolle => {
      expect(darfVorlageDrucken(report, rolle)).toBe(true);
    });
  });

  it('Report-PDF: keine Gäste, kein Agent, keine unbekannte Rolle', () => {
    const report = pdfVorlage('report');
    ['gast', 'agent', 'investor', '', null, undefined].forEach(rolle => {
      expect(darfVorlageDrucken(report, rolle)).toBe(false);
    });
  });

  it('Kalender-PDF: jede Rolle, die die Function überhaupt durchlässt', () => {
    expect(darfVorlageDrucken(pdfVorlage('kalender'), 'kunde')).toBe(true);
    expect(darfVorlageDrucken(pdfVorlage('kalender'), 'mitarbeiter')).toBe(true);
  });

  it('unbekannte Vorlage: kein Freibrief', () => {
    expect(pdfVorlage('gibtsnicht')).toBeNull();
    expect(darfVorlageDrucken(null, 'admin')).toBe(false);
  });
});
