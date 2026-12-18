import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { rechnungConfig } from '../core/form/config/RechnungFormConfig.js';
import { rechnungContractingConfig } from '../core/form/config/RechnungContractingFormConfig.js';
import { BELEG_MAX_BYTES } from '../core/form/config/rechnungBelegGrenze.js';

const require = createRequire(import.meta.url);
const server = require('../../netlify/functions/_shared/ablage/dokument.js');

const MIB = 1024 * 1024;
const feld = (config, name) => config.fields.find((f) => f.name === name);

describe('Rechnungserstellung: Größe pro Beleg-Datei', () => {
  it('erlaubt Sammel-PDFs über 10 MB', () => {
    expect(BELEG_MAX_BYTES).toBeGreaterThan(10 * MIB);
  });

  it.each([
    ['Rechnung', rechnungConfig],
    ['Contracting-Rechnung', rechnungContractingConfig],
  ])('%s: belege_files nutzt die gemeinsame Grenze', (_name, config) => {
    expect(feld(config, 'belege_files').maxFileSize).toBe(BELEG_MAX_BYTES);
  });

  it('bleibt unter dem, was der Server annimmt', () => {
    expect(BELEG_MAX_BYTES).toBeLessThanOrEqual(server.MAX_BYTES);
  });

  it('Rechnungs-PDFs bleiben bei 10 MB (Liky liest sie aus)', () => {
    expect(feld(rechnungConfig, 'pdf_file').maxFileSize).toBe(10 * MIB);
    expect(feld(rechnungContractingConfig, 'pdf_file').maxFileSize).toBe(10 * MIB);
  });
});
