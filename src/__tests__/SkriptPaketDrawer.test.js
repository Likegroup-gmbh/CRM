import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SkriptPaketDrawer } from '../modules/skripte/SkriptPaketDrawer.js';
import {
  loadKampagneSkripteFuerPaket, loadKampagneAnsprechpartner, loadSkriptPaket, ensureSkriptPaket, setPaketSkripte
} from '../modules/skripte/skriptPaketApi.js';
import { teilenAdapter } from '../core/components/shareTeilenKnopf.js';
import { renderSkripteTeilenKnopf, renderSkripteTeilenMenuEintrag } from '../modules/skripte/skriptPaketTeilen.js';

vi.mock('../modules/skripte/skriptPaketApi.js', () => ({
  loadKampagneSkripteFuerPaket: vi.fn(),
  loadKampagneAnsprechpartner: vi.fn(),
  loadSkriptPaket: vi.fn(),
  ensureSkriptPaket: vi.fn(),
  setPaketSkripte: vi.fn(),
}));

vi.mock('../modules/share/shareApi.js', () => ({
  shareApi: {
    plan: vi.fn(async ({ emails } = {}) => ({
      listLink: [],
      guest: (emails || []).map((email) => email.toLowerCase()).filter((email) => !email.startsWith('konto@')),
      blocked: [],
    })),
  },
}));

const linda = { id: 'linda', vorname: 'Linda', nachname: 'L' };
const max = { id: 'max', vorname: 'Max', nachname: 'M' };

const SKRIPTE = [
  { id: 's1', titel: 'Eins', status: 'freigegeben', nr: 1, creator: linda, creatorIds: ['linda'] },
  { id: 's2', titel: 'Zwei', status: 'entwurf', nr: 2, creator: linda, creatorIds: ['linda'] },
  { id: 's3', titel: 'Drei', status: 'archiviert', nr: 3, creator: max, creatorIds: ['max'] },
];

function knopfAus(html) {
  document.body.insertAdjacentHTML('beforeend', html);
  return document.body.lastElementChild;
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.isInternal = () => true;
  window.toastSystem = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
  loadKampagneSkripteFuerPaket.mockResolvedValue(SKRIPTE);
  loadKampagneAnsprechpartner.mockResolvedValue([
    { id: 'ap1', name: 'Kim Kunde', email: 'Kim@Kunde.de' },
    { id: 'ap2', name: 'Konto Kunde', email: 'konto@kunde.de' },
  ]);
  loadSkriptPaket.mockResolvedValue({ paket: null, share: null, skriptIds: [] });
  ensureSkriptPaket.mockResolvedValue({ id: 'paket-1' });
  setPaketSkripte.mockResolvedValue();
});

afterEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

describe('SkriptPaketDrawer (nur Auswahl)', () => {
  it('wählt ohne Paket alle nicht archivierten Skripte vor und hat kein Zugangs-Formular', async () => {
    const drawer = new SkriptPaketDrawer();
    await drawer.open({ kampagneId: 'k1', kampagneName: 'Sommer' });

    expect([...drawer.checked].sort()).toEqual(['s1', 's2']);
    expect(document.querySelector('#skript-paket-email')).toBeNull();
    expect(document.querySelector('[data-rotate]')).toBeNull();
    expect(document.querySelector('#skript-paket-submit').textContent).toBe('Auswahl speichern');
    drawer.close();
  });

  it('speichert die Auswahl am Paket des Creators und meldet sie zurück', async () => {
    const onGespeichert = vi.fn();
    const drawer = new SkriptPaketDrawer();
    await drawer.open({ kampagneId: 'k1', kampagneName: 'Sommer', creatorId: 'linda', onGespeichert });

    await drawer.submit();

    expect(ensureSkriptPaket).toHaveBeenCalledWith('k1', 'linda');
    expect(setPaketSkripte).toHaveBeenCalledWith('paket-1', ['s1', 's2']);
    expect(onGespeichert).toHaveBeenCalledWith({ paket: { id: 'paket-1' }, creatorId: 'linda', titel: ['Eins', 'Zwei'] });
    expect(drawer.panel).toBeNull();
  });

  it('speichert ohne Auswahl nichts', async () => {
    const drawer = new SkriptPaketDrawer();
    await drawer.open({ kampagneId: 'k1' });
    drawer.checked.clear();
    await drawer.submit();
    expect(setPaketSkripte).not.toHaveBeenCalled();
    expect(window.toastSystem.warning).toHaveBeenCalled();
    drawer.close();
  });
});

describe('Teilen-Adapter skript_paket', () => {
  it('rendert Knopf und Menü-Eintrag mit Kampagne und Creator', () => {
    const knopf = knopfAus(renderSkripteTeilenKnopf({ kampagneId: 'k1', kampagneName: 'Sommer' }));
    expect(knopf.dataset).toMatchObject({ entityType: 'skript_paket', kampagneId: 'k1', creatorId: '' });
    const eintrag = knopfAus(renderSkripteTeilenMenuEintrag({ kampagneId: 'k1', creatorId: 'linda', anker: '#ed-kopf-menu' }));
    expect(eintrag.dataset).toMatchObject({ shareAnker: '#ed-kopf-menu', kampagneId: 'k1', creatorId: 'linda' });
    expect(eintrag.textContent).toContain('Skripte dieses Creators teilen');
  });

  it('legt beim Öffnen das Paket mit Standardauswahl an und liefert Titel für die Mail', async () => {
    const knopf = knopfAus(renderSkripteTeilenKnopf({ kampagneId: 'k1', kampagneName: 'Sommer', creatorId: 'linda' }));
    const ctx = await teilenAdapter('skript_paket').vorbereiten(knopf);

    expect(setPaketSkripte).toHaveBeenCalledWith('paket-1', ['s1', 's2']);
    expect(ctx).toMatchObject({
      entityId: 'paket-1',
      entityName: 'Linda L · Sommer',
      startRechte: 'feedback',
      createExtra: { scriptTitles: ['Eins', 'Zwei'] },
      skripte: { anzahl: 2, kampagneId: 'k1', creatorId: 'linda' },
    });
    expect(ctx.vorschlaege.map((v) => v.email)).toEqual(['kim@kunde.de']);
  });

  it('übernimmt eine gespeicherte Auswahl unverändert', async () => {
    loadSkriptPaket.mockResolvedValue({ paket: { id: 'paket-9' }, share: null, skriptIds: ['s3'] });
    const knopf = knopfAus(renderSkripteTeilenKnopf({ kampagneId: 'k1', kampagneName: 'Sommer' }));
    const ctx = await teilenAdapter('skript_paket').vorbereiten(knopf);
    expect(setPaketSkripte).not.toHaveBeenCalled();
    expect(ctx).toMatchObject({ entityId: 'paket-9', entityName: 'Sommer', createExtra: { scriptTitles: ['Drei'] } });
  });

  it('bricht ohne Kampagne oder ohne Skripte ab', async () => {
    const ohneKampagne = knopfAus(renderSkripteTeilenKnopf({ kampagneId: '' }));
    expect(await teilenAdapter('skript_paket').vorbereiten(ohneKampagne)).toBeNull();
    loadKampagneSkripteFuerPaket.mockResolvedValue([]);
    const knopf = knopfAus(renderSkripteTeilenKnopf({ kampagneId: 'k1' }));
    expect(await teilenAdapter('skript_paket').vorbereiten(knopf)).toBeNull();
  });
});
