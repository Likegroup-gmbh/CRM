import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../core/AuftragsbestaetigungUploader.js', () => ({
  uploadAuftragsbestaetigungen: vi.fn(),
  deleteAuftragsbestaetigung: vi.fn()
}));
vi.mock('../modules/auth/CurrentUser.js', () => ({ getCurrentBenutzerId: vi.fn(async () => 'b1') }));
vi.mock('../modules/auftrag/logic/auftragsbestaetigungen.js', async (orig) => ({
  ...(await orig()),
  ladeAuftragsbestaetigungen: vi.fn()
}));

import {
  uploadAuftragsbestaetigungen,
  deleteAuftragsbestaetigung
} from '../core/AuftragsbestaetigungUploader.js';
import { ladeAuftragsbestaetigungen } from '../modules/auftrag/logic/auftragsbestaetigungen.js';
import { AuftragsbestaetigungDrawer, AB_MAX_SIZE } from '../modules/auftrag/AuftragsbestaetigungDrawer.js';

const SP = 'https://t.sharepoint.com/sites/crm/Aufträge/A/';
const ab = (id, dateiname) => ({ id, auftrag_id: 'a1', dateiname, dropbox_file_url: `${SP}${dateiname}`, dateigroesse: 1000 });
const pdf = (name, size = 4) => {
  const f = new File(['%PDF'], name, { type: 'application/pdf' });
  if (size !== 4) Object.defineProperty(f, 'size', { value: size });
  return f;
};

const auftrag = (dateien = []) => ({
  id: 'a1',
  angebotsnummer: 'A-2026-0150',
  auftragsname: 'Winterkampagne',
  unternehmen: { id: 'u1', firmenname: 'Lumo Energie GmbH' },
  auftragsbestaetigungen: dateien
});

const $ = (sel) => document.querySelector(sel);
const speichernBtn = () => $('#auftragsbestaetigung-drawer-speichern');
let drawer;
let onGespeichert;

function oeffnen(a = auftrag()) {
  drawer = new AuftragsbestaetigungDrawer();
  onGespeichert = vi.fn();
  drawer.open(a, onGespeichert);
  return a;
}

beforeEach(() => {
  vi.clearAllMocks();
  window.isInternal = () => true;
  window.isAdmin = () => true;
  window.toastSystem = { show: vi.fn() };
  URL.createObjectURL = vi.fn(() => 'blob:vorschau');
  URL.revokeObjectURL = vi.fn();
  ladeAuftragsbestaetigungen.mockResolvedValue(new Map());
});

afterEach(() => {
  drawer?.destroy();
  document.body.innerHTML = '';
});

describe('Auftragsbestätigung-Drawer: Aufbau', () => {
  it('zeigt Unternehmen und Auftrag gesperrt aus der Zeile, ohne Dokumenttyp', () => {
    oeffnen();
    const text = $('#auftragsbestaetigung-drawer').textContent;
    expect($('.drawer-title').textContent).toBe('PDF hinzufügen');
    expect(text).toContain('(aus Auftrag)');
    expect(text).toContain('Lumo Energie GmbH');
    expect(text).toContain('A-2026-0150 · Winterkampagne');
    expect(document.querySelectorAll('.ab-drawer__gesperrt')).toHaveLength(2);
    expect(text).not.toContain('Dokumenttyp');
    expect($('#auftragsbestaetigung-drawer select')).toBeNull();
  });

  it('listet gespeicherte Dateien, Speichern bleibt ohne Änderung aus', () => {
    oeffnen(auftrag([ab('d1', 'AB.pdf')]));
    const item = $('.uploader-item--existing');
    expect(item.textContent).toContain('AB.pdf');
    expect(item.textContent).toContain('Gespeichert');
    expect(speichernBtn().disabled).toBe(true);
  });

  it('nimmt PDF, JPG und PNG bis 25 MB an, größere oder andere Dateien nicht', () => {
    oeffnen();
    expect($('.uploader input[type="file"]').getAttribute('accept')).toContain('application/pdf');
    drawer.uploader.handleFiles([
      pdf('gross.pdf', AB_MAX_SIZE + 1),
      new File(['x'], 'notiz.txt', { type: 'text/plain' }),
      new File(['x'], 'scan.png', { type: 'image/png' })
    ]);
    expect(drawer.uploader.files.map((f) => f.name)).toEqual(['scan.png']);
    expect($('.uploader-error').textContent).toContain('Datei zu groß');
    expect($('.uploader-error').textContent).toContain('Dateityp nicht erlaubt');
    expect(speichernBtn().disabled).toBe(false);
  });

  it('Mitarbeiter ohne Admin können gespeicherte Dateien nicht entfernen', () => {
    window.isAdmin = () => false;
    oeffnen(auftrag([ab('d1', 'AB.pdf')]));
    expect($('#auftragsbestaetigung-drawer').classList.contains('ab-drawer--ohne-loeschen')).toBe(true);
    drawer.uploader.removeExistingFile('d1');
    expect(speichernBtn().disabled).toBe(true);
  });
});

describe('Auftragsbestätigung-Drawer: Speichern', () => {
  it('Abbrechen verwirft die Auswahl ohne Upload', () => {
    oeffnen();
    drawer.uploader.handleFiles([pdf('AB.pdf')]);
    $('#auftragsbestaetigung-drawer-abbrechen').click();
    expect(uploadAuftragsbestaetigungen).not.toHaveBeenCalled();
    expect(onGespeichert).not.toHaveBeenCalled();
  });

  it('lädt neue Dateien als Auftragsbestätigung hoch und meldet den neuen Stand', async () => {
    const a = oeffnen();
    uploadAuftragsbestaetigungen.mockResolvedValue({ successes: [{ id: 'd9', dateiname: 'AB.pdf' }], errors: [] });
    ladeAuftragsbestaetigungen.mockResolvedValue(new Map([['a1', [ab('d9', 'AB.pdf')]]]));

    const close = vi.spyOn(drawer, 'close');
    drawer.uploader.handleFiles([pdf('AB.pdf')]);
    await drawer.speichern();

    expect(uploadAuftragsbestaetigungen).toHaveBeenCalledWith([expect.any(File)], { auftragId: 'a1', uploadedById: 'b1' });
    expect(uploadAuftragsbestaetigungen.mock.calls[0][1]).not.toHaveProperty('dokumentTyp');
    expect(onGespeichert).toHaveBeenCalledWith([expect.objectContaining({ id: 'd9' })]);
    expect(a.auftragsbestaetigungen).toHaveLength(1);
    expect(window.toastSystem.show).toHaveBeenCalledWith('1 Datei(en) hochgeladen', 'success');
    expect(close).toHaveBeenCalled();
  });

  it('Admin: markierte Dateien werden vor dem Upload gelöscht', async () => {
    oeffnen(auftrag([ab('d1', 'Alt.pdf'), ab('d2', 'Bleibt.pdf')]));
    deleteAuftragsbestaetigung.mockResolvedValue();
    ladeAuftragsbestaetigungen.mockResolvedValue(new Map([['a1', [ab('d2', 'Bleibt.pdf')]]]));

    drawer.uploader.removeExistingFile('d1');
    expect(speichernBtn().disabled).toBe(false);
    await drawer.speichern();

    expect(deleteAuftragsbestaetigung).toHaveBeenCalledWith('d1');
    expect(uploadAuftragsbestaetigungen).not.toHaveBeenCalled();
    expect(onGespeichert).toHaveBeenCalledWith([expect.objectContaining({ id: 'd2' })]);
  });

  it('Teilerfolg: Erfolge bleiben gespeichert, nur Fehlschläge stehen zum erneuten Versuch', async () => {
    oeffnen();
    uploadAuftragsbestaetigungen.mockResolvedValue({
      successes: [{ id: 'd9', dateiname: 'Gut.pdf' }],
      errors: [{ fileName: 'Kaputt.pdf', error: 'Netzwerkfehler' }]
    });
    ladeAuftragsbestaetigungen.mockResolvedValue(new Map([['a1', [ab('d9', 'Gut.pdf')]]]));

    const close = vi.spyOn(drawer, 'close');
    drawer.uploader.handleFiles([pdf('Gut.pdf'), pdf('Kaputt.pdf')]);
    await drawer.speichern();

    expect(close).not.toHaveBeenCalled();
    expect(onGespeichert).toHaveBeenCalledWith([expect.objectContaining({ id: 'd9' })]);
    expect(drawer.uploader.files.map((f) => f.name)).toEqual(['Kaputt.pdf']);
    expect($('.uploader-item--existing').textContent).toContain('Gut.pdf');
    expect($('#auftragsbestaetigung-drawer-fehler').hidden).toBe(false);
    expect($('#auftragsbestaetigung-drawer-fehler').textContent).toContain('Kaputt.pdf: Netzwerkfehler');
    expect(speichernBtn().disabled).toBe(false);

    uploadAuftragsbestaetigungen.mockResolvedValue({ successes: [{ id: 'd10', dateiname: 'Kaputt.pdf' }], errors: [] });
    await drawer.speichern();
    expect(uploadAuftragsbestaetigungen.mock.calls[1][0].map((f) => f.name)).toEqual(['Kaputt.pdf']);
  });

  it('kann den Stand nicht neu laden: rechnet ihn aus Löschungen und Erfolgen', async () => {
    oeffnen(auftrag([ab('d1', 'Alt.pdf')]));
    deleteAuftragsbestaetigung.mockResolvedValue();
    uploadAuftragsbestaetigungen.mockResolvedValue({ successes: [{ id: 'd9', dateiname: 'Neu.pdf', fileUrl: `${SP}Neu.pdf` }], errors: [] });
    ladeAuftragsbestaetigungen.mockRejectedValue(new Error('offline'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    drawer.uploader.removeExistingFile('d1');
    drawer.uploader.handleFiles([pdf('Neu.pdf')]);
    await drawer.speichern();

    expect(onGespeichert.mock.calls[0][0].map((d) => d.id)).toEqual(['d9']);
    warn.mockRestore();
  });
});
