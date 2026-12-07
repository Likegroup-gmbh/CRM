// LinkSkriptDrawer.test.js
// Drawer "Skript verknüpfen" aus der Kooperationstabelle: Skripte der Kampagne als Tabelle,
// Einzelauswahl, Verknüpfen über den Footer.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ loadSkripte: vi.fn(), verknuepfeMitVideo: vi.fn(), loeseVerknuepfung: vi.fn() }));

vi.mock('../modules/skripte/SkripteService.js', () => ({ skripteService: mocks }));
vi.mock('../modules/strategie/VideoPickerOptions.js', () => ({ buildVideoDisplayName: () => 'Video 1' }));

const { LinkSkriptDrawer } = await import('../modules/skripte/LinkSkriptDrawer.js');

const SKRIPTE = [
  { id: 's1', titel: 'Morgenroutine', status: 'freigegeben', produkt: { id: 'p1', name: 'Serum' } },
  { id: 's2', titel: 'Unboxing', status: 'entwurf', produkt: null },
  { id: 's3', titel: null, hook: 'Was ich nie wieder kaufe', status: null, produkt: { name: 'Creme' } }
];

function abfrage(ergebnis) {
  const q = {
    select: () => q, eq: () => q, in: () => q, not: () => q,
    then: (res, rej) => Promise.resolve(ergebnis).then(res, rej)
  };
  return q;
}

const flush = () => new Promise(r => setTimeout(r, 0));
const $ = (sel) => document.querySelector(`#link-skript-drawer ${sel}`);
const $$ = (sel) => [...document.querySelectorAll(`#link-skript-drawer ${sel}`)];
const zeile = (id) => $(`tr[data-skript-id="${id}"]`);
const zellen = (id) => [...zeile(id).querySelectorAll('td')].map(td => td.textContent.trim());

async function oeffnen(video = { id: 'v1', skript_id: 's1' }) {
  const onSuccess = vi.fn();
  await new LinkSkriptDrawer().open({
    video, kooperation: { name: 'Koop Glow', creator: { vorname: 'Mia', nachname: 'K' } }, kampagneId: 'ka1', onSuccess
  });
  await flush();
  return onSuccess;
}

beforeEach(() => {
  document.body.innerHTML = '';
  Object.values(mocks).forEach(m => m.mockReset());
  mocks.loadSkripte.mockResolvedValue(SKRIPTE.map(s => ({ ...s })));
  mocks.verknuepfeMitVideo.mockResolvedValue();
  window.supabase = {
    from: (tabelle) => abfrage(tabelle === 'kooperationen'
      ? { data: [{ id: 'k1' }], error: null }
      : { data: [{ id: 'v1', skript_id: 's1' }, { id: 'v2', skript_id: 's1' }], error: null })
  };
  window.toastSystem = { show: vi.fn() };
});

afterEach(() => {
  delete window.supabase;
  delete window.toastSystem;
});

describe('Skript verknüpfen', () => {
  it('zeigt Skripte als Tabelle mit Produkt, Status und Verknüpfungen', async () => {
    await oeffnen();
    expect(document.getElementById('link-skript-drawer').classList.contains('drawer-panel--tabelle')).toBe(true);
    expect($('.drawer-subtitle').textContent).toBe('Mia K · Koop Glow · Video 1');
    expect(zellen('s1').slice(1)).toEqual(['Morgenroutine', 'Serum', 'Freigegeben', '2 Videos']);
    expect(zellen('s3').slice(1)).toEqual(['Was ich nie wieder kaufe', 'Creme', '-', '-']);
    expect(zeile('s1').classList.contains('is-gewaehlt')).toBe(true);
    expect($('[data-status]').textContent).toBe('Bereits verknüpft');
    expect($('[data-action="entfernen"]')).not.toBeNull();
    expect($('[data-action="open-linked-skript"]')).not.toBeNull();
  });

  it('wählt ein anderes Skript und verknüpft es über den Footer', async () => {
    const onSuccess = await oeffnen();
    zeile('s2').querySelector('.drawer-tabelle__name').click();
    expect($$('[data-skript-wahl]:checked')).toHaveLength(1);
    expect($('[data-action="verknuepfen"]').disabled).toBe(false);

    $('[data-action="verknuepfen"]').click();
    await flush();
    expect(mocks.verknuepfeMitVideo).toHaveBeenCalledWith('v1', 's2', { freigegeben: false });
    expect(onSuccess).toHaveBeenCalled();
  });

  it('ohne bestehende Verknüpfung kein Entfernen, Klick auf die Zeile hebt die Auswahl wieder auf', async () => {
    await oeffnen({ id: 'v3', skript_id: null });
    expect($('[data-action="entfernen"]')).toBeNull();
    zeile('s1').click();
    expect($('[data-status]').textContent).toBe('1 Skript gewählt');
    zeile('s1').click();
    expect($('[data-status]').textContent).toBe('Nichts ausgewählt');
  });

  it('verlinkt das Produkt als Pill und springt ohne Zeilenauswahl zum Produkt', async () => {
    window.navigateTo = vi.fn();
    await oeffnen({ id: 'v3', skript_id: null });
    zeile('s1').querySelector('a.verknuepfung-pill').click();
    expect(window.navigateTo).toHaveBeenCalledWith('/produkt/p1');
    expect(zeile('s1').classList.contains('is-gewaehlt')).toBe(false);
    delete window.navigateTo;
  });

  it('filtert per Suche', async () => {
    await oeffnen();
    const suche = $('[data-suche]');
    suche.value = 'kaufe';
    suche.dispatchEvent(new Event('input'));
    expect($$('tr[data-skript-id]').map(z => z.dataset.skriptId)).toEqual(['s3']);
    expect($('[data-zaehler]').textContent).toBe('1 Skript');
  });
});
