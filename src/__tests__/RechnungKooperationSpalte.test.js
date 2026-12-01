import { beforeEach, describe, expect, it } from 'vitest';
import { RechnungList } from '../modules/rechnung/RechnungList.js';
import { updateTableRows, getRechnungColumnCount } from '../modules/rechnung/RechnungListRenderer.js';
import RechnungDataModule from '../core/data/entities/RechnungDataModule.js';

const optionen = (list) => ({
  isAdmin: true,
  statusOptions: list.statusOptions,
  activeStatusTab: 'alle',
  activeTypeTab: 'rechnung',
  currentMonth: 7,
  currentYear: 2026,
  notizMap: new Map(),
  hasActiveFilters: false
});

describe('Rechnungsliste: Spalte Kooperation', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.currentUser = { rolle: 'admin', permissions: {} };
    window.isAdmin = () => true;
    window.isInvestor = () => false;
    window.isKunde = () => false;
    window.isMitarbeiter = () => false;
    window.validatorSystem = { sanitizeHtml: value => value };
    window.setHeadline = () => {};
    window.setContentSafely = (_el, html) => { document.body.innerHTML = html; };
  });

  it('steht direkt hinter Auftrag, die Zellen passen zur Kopfzeile', async () => {
    const list = new RechnungList();
    list.render();
    const kopf = [...document.querySelectorAll('.rechnung-table-container thead th')];
    const auftrag = kopf.findIndex(th => th.classList.contains('col-auftrag'));
    expect(kopf[auftrag + 1].textContent).toBe('Kooperation');
    expect(kopf).toHaveLength(getRechnungColumnCount(true));

    await updateTableRows([{ id: 'r1', rechnung_nr: 'RE-1', status: 'Offen' }], optionen(list));
    expect(document.querySelectorAll('#rechnungen-table-body tr:first-child td')).toHaveLength(getRechnungColumnCount(true));
  });

  it('verlinkt die Kooperation als Pill, ohne Kooperation steht ein Strich', async () => {
    const list = new RechnungList();
    list.render();
    await updateTableRows([
      { id: 'r1', rechnung_nr: 'RE-1', status: 'Offen', kooperation: { id: 'k1', name: 'Sila Kocabas 72/250' } },
      { id: 'r2', rechnung_nr: 'RE-2', status: 'Offen', kooperation: null }
    ], optionen(list));

    const pill = document.querySelector('tr[data-id="r1"] td.col-kooperation a.verknuepfung-pill');
    expect(pill.dataset.table).toBe('kooperation');
    expect(pill.dataset.id).toBe('k1');
    expect(pill.textContent).toContain('Sila Kocabas 72/250');
    expect(document.querySelector('tr[data-id="r2"] td.col-kooperation').textContent.trim()).toBe('-');
  });

  it('laedt die Kooperation mit', () => {
    expect(RechnungDataModule.buildSelectClause({})).toContain('kooperation:kooperationen!rechnung_kooperation_id_fkey(id, name)');
  });
});
