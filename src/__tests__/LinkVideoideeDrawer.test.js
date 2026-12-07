// LinkVideoideeDrawer.test.js
// Drawer "Videoidee verknüpfen": Tabelle gruppiert nach Konzept-Freigabe, Einzelauswahl,
// Freigeben direkt aus der Tabelle, Verknüpfen über den Footer.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ setSkriptFreigabe: vi.fn(), update: vi.fn() }));

vi.mock('../modules/strategie/service/strategieFreigabe.js', () => ({ setSkriptFreigabe: mocks.setSkriptFreigabe }));
vi.mock('../modules/produktion/ProduktionService.js', () => ({ scopeKoopsByLinie: (q) => q }));

const { openLinkVideoideeDrawer } = await import('../modules/kampagne/LinkVideoideeDrawer.js');

const IDEEN = [
  { id: 'i1', beschreibung: 'Morgenroutine mit Serum', skript_freigabe: true, produkt: { id: 'p1', name: 'Serum' }, strategie: { name: 'Konzept A' } },
  { id: 'i2', beschreibung: 'Unboxing am Küchentisch', skript_freigabe: false, produkt: null, strategie: { name: 'Konzept A' } },
  { id: 'i3', beschreibung: 'Vorher-Nachher', skript_freigabe: false, produkt: { id: 'p2', name: 'Creme' }, strategie: { name: 'Konzept B' } }
];

function abfrage(ergebnis) {
  const q = {
    select: () => q, order: () => q, eq: () => q, in: () => q, or: () => q,
    update: (patch) => { mocks.update(patch); return q; },
    then: (res, rej) => Promise.resolve(ergebnis).then(res, rej)
  };
  return q;
}

const flush = () => new Promise(r => setTimeout(r, 0));
const $ = (sel) => document.querySelector(`#link-videoidee-drawer ${sel}`);
const $$ = (sel) => [...document.querySelectorAll(`#link-videoidee-drawer ${sel}`)];
const zeile = (id) => $(`tr[data-idee-id="${id}"]`);
const gruppen = () => $$('.drawer-tabelle__gruppe').map(g => g.textContent.replace(/\s+/g, ' ').trim());

async function oeffnen(extra = {}) {
  const opts = {
    video: { id: 'v1', strategie_item_id: 'i1' }, kampagneId: 'ka1',
    kannFreigeben: true, onDone: vi.fn(), onFreigabe: vi.fn(), ...extra
  };
  await openLinkVideoideeDrawer(opts);
  await flush();
  return opts;
}

beforeEach(() => {
  document.body.innerHTML = '';
  Object.values(mocks).forEach(m => m.mockReset());
  window.supabase = {
    from: (tabelle) => {
      if (tabelle === 'strategie') return abfrage({ data: [{ id: 's1' }], error: null });
      if (tabelle === 'strategie_items') return abfrage({ data: IDEEN.map(i => ({ ...i })), error: null });
      return abfrage({ error: null });
    }
  };
  window.toastSystem = { show: vi.fn() };
});

afterEach(() => {
  delete window.supabase;
  delete window.toastSystem;
});

describe('Tabelle und Auswahl', () => {
  it('gruppiert nach Konzept-Freigabe und wählt die verknüpfte Idee vor', async () => {
    await oeffnen();
    expect(document.getElementById('link-videoidee-drawer').classList.contains('drawer-panel--tabelle')).toBe(true);
    expect(gruppen()).toEqual(['Konzept freigegeben 1', 'Noch nicht freigegeben 2']);
    expect(zeile('i1').classList.contains('is-gewaehlt')).toBe(true);
    expect(zeile('i1').querySelector('.status-badge').textContent).toBe('Freigegeben');
    expect(zeile('i2').querySelectorAll('td')[2].textContent).toBe('-');
    expect($('[data-status]').textContent).toBe('Bereits verknüpft');
    expect($('[data-action="verknuepfen"]').disabled).toBe(true);
  });

  it('wählt immer nur eine Idee und verknüpft erst über den Footer', async () => {
    const opts = await oeffnen();
    zeile('i3').querySelector('.drawer-tabelle__name').click();
    expect($$('[data-idee-wahl]:checked')).toHaveLength(1);
    expect(zeile('i3').querySelector('[data-idee-wahl]').checked).toBe(true);
    expect($('[data-status]').textContent).toBe('1 Videoidee gewählt');
    expect(mocks.update).not.toHaveBeenCalled();

    $('[data-action="verknuepfen"]').click();
    await flush();
    expect(mocks.update).toHaveBeenCalledWith({ strategie_item_id: 'i3' });
    expect(opts.onDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'i3' }));
  });

  it('verlinkt das Produkt als Pill und springt ohne Zeilenauswahl zum Produkt', async () => {
    window.navigateTo = vi.fn();
    await oeffnen();
    const pill = zeile('i3').querySelector('a.verknuepfung-pill');
    expect(pill.getAttribute('href')).toBe('/produkt/p2');
    pill.click();
    expect(window.navigateTo).toHaveBeenCalledWith('/produkt/p2');
    expect(zeile('i3').classList.contains('is-gewaehlt')).toBe(false);
    expect(document.getElementById('link-videoidee-drawer').classList.contains('show')).toBe(false);
    delete window.navigateTo;
  });

  it('zeigt Kunden das Produkt ohne Link', async () => {
    window.permissionSystem = { isKunde: true };
    await oeffnen();
    expect(zeile('i3').querySelector('a.verknuepfung-pill')).toBeNull();
    expect(zeile('i3').querySelector('.verknuepfung-pill--statisch').textContent.trim()).toBe('Creme');
    delete window.permissionSystem;
  });

  it('filtert per Suche über Beschreibung und Produkt', async () => {
    await oeffnen();
    const suche = $('[data-suche]');
    suche.value = 'creme';
    suche.dispatchEvent(new Event('input'));
    expect($$('tr[data-idee-id]').map(z => z.dataset.ideeId)).toEqual(['i3']);
    expect($('[data-zaehler]').textContent).toBe('1 Videoidee');
  });
});

describe('Konzept freigeben aus dem Drawer', () => {
  it('gibt frei, verschiebt die Zeile in die freigegebene Gruppe und meldet es der Tabelle', async () => {
    mocks.setSkriptFreigabe.mockResolvedValue({ id: 'p9', name: 'Auto-Produkt' });
    const opts = await oeffnen();
    zeile('i2').querySelector('[data-freigeben]').click();
    await flush();

    expect(mocks.setSkriptFreigabe).toHaveBeenCalledWith('i2', true);
    expect(gruppen()).toEqual(['Konzept freigegeben 2', 'Noch nicht freigegeben 1']);
    expect(zeile('i2').querySelector('.status-badge')).not.toBeNull();
    expect(zeile('i2').querySelector('a.verknuepfung-pill').getAttribute('href')).toBe('/produkt/p9');
    expect(zeile('i2').classList.contains('is-gewaehlt')).toBe(false);
    expect(opts.onFreigabe).toHaveBeenCalledWith(expect.objectContaining({ id: 'i2', skript_freigabe: true }));
  });

  it('zeigt den Fehler und lässt die Idee offen', async () => {
    mocks.setSkriptFreigabe.mockRejectedValue(new Error('Zuerst ein Produkt zuordnen.'));
    const opts = await oeffnen();
    zeile('i2').querySelector('[data-freigeben]').click();
    await flush();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Zuerst ein Produkt zuordnen.', 'error');
    expect(zeile('i2').querySelector('[data-freigeben]')).not.toBeNull();
    expect(opts.onFreigabe).not.toHaveBeenCalled();
  });

  it('ohne Recht kein Freigabe-Button', async () => {
    await oeffnen({ kannFreigeben: false });
    expect($$('[data-freigeben]')).toHaveLength(0);
    expect(zeile('i2').querySelectorAll('td')[3].textContent).toBe('-');
  });
});
