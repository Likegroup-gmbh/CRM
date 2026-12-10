import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuftragList } from '../modules/auftrag/AuftragList.js';
import { fehlendeNummern, hatEchteReNr, mwstUndBrutto } from '../modules/auftrag/logic/teilrechnungStand.js';

const JAHR = new Date().getFullYear();

function telekom() {
  return {
    id: 'a1',
    auftragsname: 'Q4 Social Media',
    nettobetrag: 45000,
    ust_betrag: 8550,
    bruttobetrag: 53550,
    unternehmen: { id: 'u1', firmenname: 'Telekom' },
    marke: { id: 'm1', markenname: 'MagentaEINS' },
    teilrechnungen: [
      { id: 't1', position: 1, nettobetrag: 15000, re_nr: 'RE-2026-0412', rechnung_gestellt_am: '2026-10-01', re_faelligkeit: '2026-10-31' },
      { id: 't2', position: 2, nettobetrag: 15000, re_nr: 'RE-2026-0468', ust_betrag: 2850, bruttobetrag: 17850 },
      { id: 't3', position: 3, nettobetrag: 10000, re_nr: `RE-${JAHR}` }
    ]
  };
}

function mount() {
  document.body.innerHTML = '<table class="data-table auftrag-table"><tbody id="auftraege-table-body"></tbody></table>';
}

function createList({ admin = true, kunde = false } = {}) {
  const list = new AuftragList();
  list._isAdmin = admin;
  list._isKunde = kunde;
  return list;
}

const toggle = () => document.querySelector('.auftrag-teilrechnungen-toggle');
const subRows = () => [...document.querySelectorAll('tr.auftrag-teilrechnung-row')];

describe('Teilrechnungen: Stand-Logik', () => {
  it('zaehlt das bare Praefix als fehlende Nummer', () => {
    expect(hatEchteReNr(`RE-${JAHR}`)).toBe(false);
    expect(hatEchteReNr(`RE-${JAHR}-`)).toBe(false);
    expect(hatEchteReNr('')).toBe(false);
    expect(hatEchteReNr('RE-2026-0412')).toBe(true);
    expect(fehlendeNummern(telekom().teilrechnungen)).toBe(1);
  });

  it('rechnet MwSt und Brutto nach, wenn sie fehlen', () => {
    expect(mwstUndBrutto({ nettobetrag: 10000 })).toEqual({ netto: 10000, mwst: 1900, brutto: 11900 });
    expect(mwstUndBrutto({ nettobetrag: 100, ust_prozent: 7 })).toEqual({ netto: 100, mwst: 7, brutto: 107 });
    expect(mwstUndBrutto({ nettobetrag: 15000, ust_betrag: 2850, bruttobetrag: 17850 }).brutto).toBe(17850);
  });
});

describe('Teilrechnungen: Zelle in der Hauptzeile', () => {
  beforeEach(() => {
    window.validatorSystem = { sanitizeHtml: (value) => value };
    window.currentUser = { id: 'admin-1', rolle: 'admin' };
  });

  it('zeigt Anzahl und "1 fehlt"', () => {
    const html = createList().renderTeilrechnungenZelle(telekom());
    expect(html).toContain('auftrag-teilrechnungen-anzahl">3<');
    expect(html).toContain('1 fehlt');
  });

  it('zeigt "Alle angelegt", wenn jede Teilrechnung eine Nummer hat', () => {
    const a = telekom();
    a.teilrechnungen[2].re_nr = 'RE-2026-0501';
    const html = createList().renderTeilrechnungenZelle(a);
    expect(html).toContain('Alle angelegt');
    expect(html).not.toContain('fehlt');
  });

  it('nennt mehrere fehlende Nummern im Plural', () => {
    const a = telekom();
    a.teilrechnungen.forEach(tr => { tr.re_nr = null; });
    expect(createList().renderTeilrechnungenZelle(a)).toContain('3 fehlen');
  });

  it('zeigt Kunden keinen Stand', () => {
    const html = createList({ admin: false, kunde: true }).renderTeilrechnungenZelle(telekom());
    expect(html).not.toContain('fehlt');
    expect(html).toContain('auftrag-teilrechnungen-toggle');
  });
});

describe('Teilrechnungen: Aufklappen', () => {
  let list;

  beforeEach(() => {
    window.validatorSystem = { sanitizeHtml: (value) => value };
    window.currentUser = { id: 'admin-1', rolle: 'admin' };
    window.navigateTo = vi.fn();
    mount();
  });

  afterEach(() => {
    list?.unbindTeilrechnungEvents();
  });

  it('klappt Unterkopf und eine Zeile je Teilrechnung auf und wieder zu', async () => {
    list = createList();
    list.bindTeilrechnungEvents();
    await list.updateTable([telekom()]);

    expect(subRows()).toHaveLength(0);
    toggle().click();

    const rows = subRows();
    expect(rows).toHaveLength(4);
    expect(rows[0].classList.contains('auftrag-teilrechnung-kopf')).toBe(true);
    expect(rows[1].querySelector('.col-unternehmen').textContent.trim()).toBe('Teilrechnung 1 von 3');
    expect(rows[3].querySelector('.status-badge').textContent).toBe('Keine Nummer');
    expect(rows[1].querySelector('.status-badge').textContent).toBe('Angelegt');
    expect(rows[3].querySelector('.col-ust').textContent).toContain('1.900');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');

    toggle().click();
    expect(subRows()).toHaveLength(0);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('haelt eine Gruppe nach dem Neuladen offen', async () => {
    list = createList();
    list.bindTeilrechnungEvents();
    await list.updateTable([telekom()]);
    toggle().click();

    await list.updateTable([telekom()]);
    expect(subRows()).toHaveLength(4);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });

  it('gibt Admins ein Nummernfeld auf die Teilrechnung', async () => {
    list = createList();
    await list.updateTable([telekom()]);
    list.toggleTeilrechnungen(toggle());

    const inputs = [...document.querySelectorAll('.auftrag-teilrechnung-nr')];
    expect(inputs).toHaveLength(3);
    expect(inputs[0].dataset.entity).toBe('auftrag_teilrechnung');
    expect(inputs[0].dataset.id).toBe('t1');
    expect(inputs[0].classList.contains('auftrag-inline-re-nr-input')).toBe(true);
    expect(inputs[2].classList.contains('is-leer')).toBe(true);
    expect(inputs[2].value).toBe(`RE-${JAHR}`);
  });

  it('zeigt Nicht-Admins die Nummer als Text', async () => {
    list = createList({ admin: false });
    await list.updateTable([telekom()]);
    list.toggleTeilrechnungen(toggle());

    expect(document.querySelector('.auftrag-teilrechnung-nr')).toBeNull();
    expect(subRows()[1].querySelector('.col-marke').textContent.trim()).toBe('RE-2026-0412');
  });

  it('nimmt ohne Teilrechnungen den Auftrag selbst als 1 von 1', async () => {
    list = createList();
    await list.updateTable([{ ...telekom(), teilrechnungen: [], re_nr: null }]);
    list.toggleTeilrechnungen(toggle());

    const input = document.querySelector('.auftrag-teilrechnung-nr');
    expect(input.dataset.entity).toBe('auftrag');
    expect(input.dataset.id).toBe('a1');
    expect(subRows()[1].querySelector('.col-unternehmen').textContent.trim()).toBe('Teilrechnung 1 von 1');
  });

  it.each([
    ['Admin', { admin: true, kunde: false }],
    ['intern', { admin: false, kunde: false }],
    ['Kunde', { admin: false, kunde: true }]
  ])('hat in den Unterzeilen so viele Spalten wie der Kopf (%s)', async (_, rolle) => {
    list = createList(rolle);
    await list.updateTable([telekom()]);
    list.toggleTeilrechnungen(toggle());

    const spalten = (row) => [...row.children].reduce((sum, td) => sum + (Number(td.getAttribute('colspan')) || 1), 0);
    const haupt = document.querySelector('tr[data-id="a1"]');
    expect(spalten(haupt)).toBe(list.getListColumnCount('auftraege'));
    subRows().forEach(row => expect(spalten(row)).toBe(list.getListColumnCount('auftraege')));
  });

  it('uebernimmt eine gespeicherte Nummer ohne Neuladen', async () => {
    list = createList();
    await list.updateTable([telekom()]);
    list.toggleTeilrechnungen(toggle());

    list.onInlineReNrUpdated({ entity: 'auftrag_teilrechnung', id: 't3', field: 're_nr', value: 'RE-2026-0501' });

    const row = subRows().find(r => r.dataset.trId === 't3');
    expect(row.querySelector('.status-badge').textContent).toBe('Angelegt');
    expect(row.querySelector('.auftrag-teilrechnung-nr').classList.contains('is-leer')).toBe(false);
    const zelle = document.querySelector('tr[data-id="a1"] td.col-teilrechnungen');
    expect(zelle.textContent).toContain('Alle angelegt');
    expect(zelle.querySelector('.auftrag-teilrechnungen-toggle').getAttribute('aria-expanded')).toBe('true');
  });

  it('springt mit Enter ins naechste leere Nummernfeld', async () => {
    list = createList();
    list.bindTeilrechnungEvents();
    const a = telekom();
    a.teilrechnungen[1].re_nr = null;
    await list.updateTable([a]);
    toggle().click();

    const [erstes, zweites] = document.querySelectorAll('.auftrag-teilrechnung-nr');
    erstes.focus();
    erstes.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(document.activeElement).toBe(zweites);
  });
});
