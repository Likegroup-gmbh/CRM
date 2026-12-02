// ProduktHinzufuegenDrawer.test.js
// Drawer "Produkt hinzufügen" aus der Kooperationstabelle: Mehrfachauswahl aus dem Bestand,
// Link mit Mini-Preview und Dubletten-Check, Anlegen mit Befüllen auf dem Server (ADR 0092).

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  searchByName: vi.fn(),
  syncEintrag: vi.fn(),
  produktVerknuepfen: vi.fn(),
  addBriefingProdukte: vi.fn(),
  liesProduktAufServerAus: vi.fn(),
  authorizedFetch: vi.fn()
}));

vi.mock('../modules/produkt/ProduktService.js', () => ({ ProduktService: { searchByName: mocks.searchByName } }));
vi.mock('../modules/kampagne/kooperationProdukte.js', () => ({ produktVerknuepfen: mocks.produktVerknuepfen }));
vi.mock('../modules/briefing/BriefingProdukte.js', () => ({ addBriefingProdukte: mocks.addBriefingProdukte }));
vi.mock('../modules/produkt/produktAuslesenServer.js', () => ({ liesProduktAufServerAus: mocks.liesProduktAufServerAus }));
vi.mock('../core/auth/getAccessToken.js', () => ({ authorizedFetch: mocks.authorizedFetch }));
vi.mock('../modules/briefing/create/briefingProduktSync.js', async (original) => ({
  ...(await original()),
  syncEintrag: mocks.syncEintrag
}));

const { openProduktHinzufuegenDrawer } = await import('../modules/produkt/ProduktHinzufuegenDrawer.js');

const BESTAND = [
  { id: 'a', name: 'Aloe Gel', kurzbeschreibung: 'Kühlt', url: 'https://glow.de/aloe' },
  { id: 'b', name: 'Bambus Bürste', kurzbeschreibung: null, url: null },
  { id: 'c', name: 'Citrus Seife', kurzbeschreibung: 'Frisch', url: 'https://glow.de/seife?ref=ig' }
];

const flush = () => new Promise(r => setTimeout(r, 0));
const $ = (sel) => document.querySelector(`#produkt-hinzufuegen-drawer ${sel}`);
const footer = () => ({
  status: $('[data-status]').textContent,
  label: $('[data-aktion-label]').textContent,
  disabled: $('[data-action="hinzufuegen"]').disabled
});

async function oeffnen(extra = {}) {
  const opts = {
    kooperationId: 'k1', unternehmenId: 'u1', unternehmenName: 'Glow GmbH', markeId: 'm1',
    briefingId: 'br1', verknuepftIds: ['x'], onDone: vi.fn(), onBefuellt: vi.fn(), ...extra
  };
  openProduktHinzufuegenDrawer(opts);
  await flush();
  return opts;
}

function linkEingeben(wert) {
  const feld = $('[data-link]');
  feld.value = wert;
  feld.dispatchEvent(new Event('paste'));
}

function vorschauAntwort(vorschau) {
  mocks.authorizedFetch.mockResolvedValue({ ok: true, json: async () => ({ ok: !!vorschau, vorschau }) });
}

beforeEach(() => {
  document.body.innerHTML = '';
  Object.values(mocks).forEach(m => m.mockReset());
  mocks.searchByName.mockResolvedValue(BESTAND.map(p => ({ ...p })));
  mocks.produktVerknuepfen.mockImplementation(async (koopId, produktId) => ({ id: `l-${produktId}`, produkt_id: produktId, produkt: { id: produktId, name: 'P' } }));
  mocks.addBriefingProdukte.mockResolvedValue();
  mocks.liesProduktAufServerAus.mockResolvedValue({ produkt: { id: 'neu', name: 'Serum aus dem Shop' }, angewendet: { felder: ['name'], bilder: 2 } });
  window.toastSystem = { show: vi.fn() };
});

afterEach(() => {
  delete window.toastSystem;
});

describe('Bestand mit Mehrfachauswahl', () => {
  it('lädt den Bestand ohne verknüpfte Produkte und zeigt Unternehmen und Anzahl', async () => {
    await oeffnen();
    expect(mocks.searchByName).toHaveBeenCalledWith('u1', '', { excludeIds: ['x'], limit: 500 });
    expect($('[data-bestand-bezug]').textContent).toBe('Glow GmbH · 3 Produkte');
    expect(document.querySelectorAll('[data-liste] input[data-produkt-id]')).toHaveLength(3);
    expect(footer()).toEqual({ status: 'Nichts ausgewählt', label: 'Hinzufügen', disabled: true });
    const panel = document.getElementById('produkt-hinzufuegen-drawer');
    expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(panel.getAttribute('aria-labelledby')).textContent).toBe('Produkt hinzufügen');
  });

  it('zeigt Gewähltes als Chips, zählt im Footer und fügt alle der Reihe nach hinzu', async () => {
    const opts = await oeffnen();
    $('[data-alle]').click();
    expect($('[data-zaehler]').textContent).toBe('3 von 3 ausgewählt');
    expect($('[data-alle]').checked).toBe(true);
    expect([...document.querySelectorAll('[data-chip-id]')].map(c => c.dataset.chipId)).toEqual(['a', 'b', 'c']);
    expect(footer()).toEqual({ status: '3 ausgewählt', label: '3 Produkte hinzufügen', disabled: false });

    document.querySelector('[data-chip-entfernen="b"]').click();
    const zeileB = document.querySelector('input[data-produkt-id="b"]');
    expect(zeileB.checked).toBe(false);
    expect(zeileB.closest('tr').classList.contains('is-gewaehlt')).toBe(false);
    expect($('[data-alle]').indeterminate).toBe(true);

    $('[data-action="hinzufuegen"]').click();
    await flush();
    expect(mocks.produktVerknuepfen.mock.calls.map(c => c[1])).toEqual(['a', 'c']);
    expect(mocks.addBriefingProdukte).toHaveBeenCalledWith('br1', ['a']);
    expect(opts.onDone).toHaveBeenCalledWith([expect.objectContaining({ id: 'l-a' }), expect.objectContaining({ id: 'l-c' })]);
    expect(mocks.liesProduktAufServerAus).not.toHaveBeenCalled();
  });

  it('wählt per Klick auf die Zeile, nicht nur über die Checkbox', async () => {
    await oeffnen();
    const zeile = document.querySelector('input[data-produkt-id="a"]').closest('tr');
    zeile.querySelector('.drawer-tabelle__name').click();
    expect(zeile.classList.contains('is-gewaehlt')).toBe(true);
    expect(footer().status).toBe('1 ausgewählt');
    zeile.querySelector('.drawer-tabelle__name').click();
    expect(footer().status).toBe('Nichts ausgewählt');
  });

  it('filtert per Suche, ohne die Auswahl zu verlieren', async () => {
    await oeffnen();
    document.querySelector('input[data-produkt-id="a"]').click();
    const suche = $('[data-suche]');
    suche.value = 'seife';
    suche.dispatchEvent(new Event('input'));
    expect([...document.querySelectorAll('[data-liste] input')].map(i => i.dataset.produktId)).toEqual(['c']);
    expect($('[data-alle]').checked).toBe(false);
    expect($('[data-alle]').indeterminate).toBe(false);
    expect(document.querySelectorAll('[data-chip-id]')).toHaveLength(1);

    const leeren = $('[data-suche-leeren]');
    expect(leeren.hidden).toBe(false);
    leeren.click();
    expect(suche.value).toBe('');
    expect(leeren.hidden).toBe(true);
    expect(document.querySelectorAll('[data-liste] input')).toHaveLength(3);
  });
});

describe('Neues Produkt per Link', () => {
  it('zeigt die Vorschau, pausiert den Bestand und legt an, verknüpft und befüllt auf dem Server', async () => {
    vorschauAntwort({ name: 'Serum', shop: 'Glowshop', preis: 24.9, waehrung: 'EUR', bildUrl: null, bilderAnzahl: 4 });
    mocks.syncEintrag.mockResolvedValue({ id: 'neu', art: 'angelegt', urlNeu: true });
    mocks.produktVerknuepfen.mockResolvedValue({ id: 'l-neu', produkt_id: 'neu', produkt: { id: 'neu', name: 'Serum' } });
    const opts = await oeffnen();

    linkEingeben('neu.de/serum');
    await flush();
    await flush();
    expect(mocks.authorizedFetch).toHaveBeenCalledWith('/.netlify/functions/produkt-link-vorschau',
      expect.objectContaining({ body: JSON.stringify({ url: 'https://neu.de/serum' }) }));
    expect($('[data-vorschau]').hidden).toBe(false);
    expect($('.produkt-link-vorschau__name').textContent).toBe('Serum');
    expect($('[data-vorschau] .produkt-hinzufuegen__info').textContent).toBe('neu.de · 24,90 € · 4 Bilder gefunden');
    expect($('[data-bestand]').classList.contains('is-pausiert')).toBe(true);
    expect($('[data-pausiert]').hidden).toBe(false);
    expect(footer()).toEqual({ status: 'Neues Produkt erkannt', label: 'Anlegen & hinzufügen', disabled: false });

    $('[data-action="hinzufuegen"]').click();
    await flush();
    await flush();
    expect(mocks.syncEintrag).toHaveBeenCalledWith({ name: 'Serum', url: 'https://neu.de/serum' }, { unternehmenId: 'u1', markeId: 'm1' });
    const [link] = opts.onDone.mock.calls[0][0];
    expect(link).toMatchObject({ id: 'l-neu', produkt_id: 'neu' });
    expect(mocks.liesProduktAufServerAus).toHaveBeenCalledWith('neu', 'https://neu.de/serum');
    expect(opts.onBefuellt).toHaveBeenCalledWith(link, expect.objectContaining({ produkt: expect.objectContaining({ name: 'Serum aus dem Shop' }) }));
  });

  it('markiert die Verknüpfung als "wird befüllt", solange der Server ausliest', async () => {
    vorschauAntwort(null);
    mocks.syncEintrag.mockResolvedValue({ id: 'neu', art: 'angelegt', urlNeu: true });
    let fertig;
    mocks.liesProduktAufServerAus.mockReturnValue(new Promise(r => { fertig = r; }));
    const opts = await oeffnen();
    linkEingeben('https://neu.de/x');
    await flush();
    $('[data-action="hinzufuegen"]').click();
    await flush();
    await flush();
    const [link] = opts.onDone.mock.calls[0][0];
    expect(link._befuellung).toBe('laeuft');
    fertig({ produkt: null, angewendet: null });
    await flush();
    expect(opts.onBefuellt).toHaveBeenCalledWith(link, { produkt: null, angewendet: null });
  });

  it('erkennt einen Link aus dem Bestand und verknüpft nur, ohne Vorschau und Auslesen', async () => {
    const opts = await oeffnen();
    linkEingeben('https://www.glow.de/seife');
    await flush();
    expect(mocks.authorizedFetch).not.toHaveBeenCalled();
    expect($('.produkt-link-vorschau__name').textContent).toBe('Citrus Seife');
    expect($('[data-name-aendern]')).toBeNull();
    expect(footer()).toEqual({ status: 'Schon im Bestand', label: 'Hinzufügen', disabled: false });

    $('[data-action="hinzufuegen"]').click();
    await flush();
    expect(mocks.syncEintrag).not.toHaveBeenCalled();
    expect(mocks.produktVerknuepfen).toHaveBeenCalledWith('k1', 'c');
    expect(opts.onDone).toHaveBeenCalledTimes(1);
    expect(mocks.liesProduktAufServerAus).not.toHaveBeenCalled();
  });

  it('übernimmt einen geänderten Namen und gibt den Bestand frei, wenn der Link geleert wird', async () => {
    vorschauAntwort({ name: 'Serum', shop: 'neu.de', preis: null, waehrung: null, bildUrl: null, bilderAnzahl: 0 });
    mocks.syncEintrag.mockResolvedValue({ id: 'neu', art: 'angelegt', urlNeu: true });
    await oeffnen();
    linkEingeben('https://neu.de/serum');
    await flush();
    await flush();
    $('[data-name-aendern]').click();
    const name = $('[data-vorschau-name]');
    name.value = 'Serum 50 ml';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    $('[data-action="hinzufuegen"]').click();
    await flush();
    expect(mocks.syncEintrag.mock.calls[0][0].name).toBe('Serum 50 ml');

    document.body.innerHTML = '';
    await oeffnen();
    linkEingeben('https://neu.de/serum');
    await flush();
    linkEingeben('');
    await flush();
    expect($('[data-vorschau]').hidden).toBe(true);
    expect($('[data-bestand]').classList.contains('is-pausiert')).toBe(false);
    expect(footer().status).toBe('Nichts ausgewählt');
  });
});
