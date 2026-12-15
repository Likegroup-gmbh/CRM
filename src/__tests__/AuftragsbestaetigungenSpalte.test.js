import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuftragList } from '../modules/auftrag/AuftragList.js';
import { ladeAuftragsbestaetigungen } from '../modules/auftrag/logic/auftragsbestaetigungen.js';
import { schliesseVerknuepfungDropdown } from '../core/ui/verknuepfungDropdown.js';

const SP = 'https://t.sharepoint.com/sites/crm/Aufträge/A/';
const ab = (id, dateiname, auftragId = 'a1') => ({
  id, auftrag_id: auftragId, dateiname, dropbox_file_url: `${SP}${dateiname}`, dropbox_file_path: `Aufträge/A/${dateiname}`
});

function fakeDokumente(zeilen, { error = null } = {}) {
  const calls = { from: [], in: [], eq: [] };
  window.supabase = {
    from: (t) => {
      calls.from.push(t);
      const q = {
        select: () => q,
        in: (c, v) => { calls.in.push([c, v]); return q; },
        eq: (c, v) => { calls.eq.push([c, v]); return q; },
        order: async () => ({ data: error ? null : zeilen, error })
      };
      return q;
    }
  };
  return calls;
}

function createList({ admin = true, kunde = false } = {}) {
  const list = new AuftragList();
  list._isAdmin = admin;
  list._isKunde = kunde;
  return list;
}

function rolle({ intern = true, admin = true } = {}) {
  window.isInternal = () => intern;
  window.isAdmin = () => admin;
}

const zelle = (html) => {
  document.body.innerHTML = `<table><tbody><tr><td>${html}</td></tr></tbody></table>`;
  return document.querySelector('td');
};

beforeEach(() => {
  window.matchMedia = () => ({ matches: true, addListener() {}, removeListener() {} });
  window.validatorSystem = { sanitizeHtml: (v) => v };
  window.currentUser = { id: 'admin-1', rolle: 'admin' };
  rolle();
});

afterEach(() => {
  schliesseVerknuepfungDropdown({ sofort: true });
  document.body.innerHTML = '';
  delete window.supabase;
});

describe('Auftragsbestätigungen laden', () => {
  it('fragt nur Auftragsbestätigungen der Seite in einer Abfrage ab und gruppiert je Auftrag', async () => {
    const calls = fakeDokumente([ab('d1', 'AB.pdf', 'a1'), ab('d2', 'Nachtrag.pdf', 'a1'), ab('d3', 'AB2.pdf', 'a2')]);
    const map = await ladeAuftragsbestaetigungen(['a1', 'a2']);

    expect(calls.from).toEqual(['auftrag_dokumente']);
    expect(calls.in).toEqual([['auftrag_id', ['a1', 'a2']]]);
    expect(calls.eq).toEqual([['dokument_typ', 'auftragsbestaetigung']]);
    expect(map.get('a1').map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(map.get('a2')).toHaveLength(1);
  });

  it('fragt ohne IDs nicht ab', async () => {
    const calls = fakeDokumente([]);
    expect((await ladeAuftragsbestaetigungen([])).size).toBe(0);
    expect(calls.from).toEqual([]);
  });

  it('ein Ladefehler lässt die Liste mit leerer Spalte weiterlaufen', async () => {
    fakeDokumente([], { error: { message: 'kaputt' } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const map = await createList().loadAuftragsbestaetigungenMap(['a1']);
    expect(map.size).toBe(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('Auftragsbestätigungen: Zelle', () => {
  it('ohne Datei: "PDF hinzufügen" für Interne, Strich für alle anderen', () => {
    const html = createList().renderAuftragsbestaetigungenZelle({ id: 'a1', auftragsbestaetigungen: [] });
    expect(html).toContain('PDF hinzufügen');
    expect(html).toContain('data-auftragsbestaetigung-drawer="a1"');

    rolle({ intern: false, admin: false });
    expect(createList().renderAuftragsbestaetigungenZelle({ id: 'a1', auftragsbestaetigungen: [] })).toBe('-');
  });

  it('eine Datei: Interne öffnen den Drawer, andere die Datei', () => {
    const auftrag = { id: 'a1', auftragsbestaetigungen: [ab('d1', 'AB_<A>.pdf')] };
    const intern = zelle(createList().renderAuftragsbestaetigungenZelle(auftrag));
    const btn = intern.querySelector('button.verknuepfung-pill');
    expect(btn.dataset.auftragsbestaetigungDrawer).toBe('a1');
    expect(btn.textContent).toBe('AB_<A>.pdf');
    expect(btn.querySelector('span').children).toHaveLength(0);

    rolle({ intern: false, admin: false });
    const extern = zelle(createList().renderAuftragsbestaetigungenZelle(auftrag));
    const link = extern.querySelector('a.verknuepfung-pill');
    expect(link.getAttribute('href')).toBe(`${SP}AB_<A>.pdf`);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.dataset.ablageDokument).toBe('auftragsdokument:d1');
    expect(extern.querySelector('[data-auftragsbestaetigung-drawer]')).toBeNull();
  });

  it('ab zwei Dateien: Chip "2 PDFs", Dateilinks und darunter "PDF hinzufügen"', () => {
    const auftrag = { id: 'a1', auftragsbestaetigungen: [ab('d1', 'AB.pdf'), ab('d2', 'Nachtrag.pdf')] };
    const td = zelle(createList().renderAuftragsbestaetigungenZelle(auftrag));
    expect(td.querySelector('.verknuepfung-chip').textContent).toBe('2 PDFs');
    const menu = td.querySelector('.verknuepfung-menu');
    expect([...menu.querySelectorAll('a.verknuepfung-pill')].map((a) => a.textContent)).toEqual(['AB.pdf', 'Nachtrag.pdf']);
    expect(menu.querySelector('.verknuepfung-popover__trenner')).not.toBeNull();
    expect(menu.querySelector('.verknuepfung-popover__aktion').dataset.auftragsbestaetigungDrawer).toBe('a1');
  });

  it('gemischte Dateitypen heißen "Dateien", ohne Upload-Recht fehlt die Aktion', () => {
    rolle({ intern: false, admin: false });
    const auftrag = { id: 'a1', auftragsbestaetigungen: [ab('d1', 'AB.pdf'), ab('d2', 'Scan.jpg')] };
    const td = zelle(createList().renderAuftragsbestaetigungenZelle(auftrag));
    expect(td.querySelector('.verknuepfung-chip').textContent).toBe('2 Dateien');
    expect(td.querySelector('.verknuepfung-popover__aktion')).toBeNull();
    expect(td.querySelector('.verknuepfung-popover__trenner')).toBeNull();
  });
});

describe('Auftragsbestätigungen: Klicks und Aktualisierung', () => {
  function mountListe(list, auftraege) {
    list._auftragRows = auftraege;
    document.body.innerHTML = '<table class="data-table auftrag-table"><tbody id="auftraege-table-body"></tbody></table>';
    document.getElementById('auftraege-table-body').innerHTML = auftraege.map((a) => list._renderAuftraegeRow(a)).join('');
  }

  const auftrag = (dateien = []) => ({
    id: 'a1', auftragsname: 'Winterkampagne', unternehmen: { id: 'u1', firmenname: 'Lumo' },
    teilrechnungen: [], auftragsbestaetigungen: dateien
  });

  it('Klick auf "PDF hinzufügen" öffnet den Drawer für den Auftrag', () => {
    const list = createList();
    mountListe(list, [auftrag()]);
    const open = vi.spyOn(list, 'openAuftragsbestaetigungDrawer').mockImplementation(() => {});
    list.bindAuftragsbestaetigungEvents();

    document.querySelector('td.col-auftragsbestaetigungen [data-auftragsbestaetigung-drawer]').click();
    expect(open).toHaveBeenCalledWith('a1');
    list.unbindAuftragsbestaetigungEvents();
  });

  it('die Aktion im offenen Dropdown schließt es und öffnet den Drawer', () => {
    const list = createList();
    mountListe(list, [auftrag([ab('d1', 'AB.pdf'), ab('d2', 'Nachtrag.pdf')])]);
    const open = vi.spyOn(list, 'openAuftragsbestaetigungDrawer').mockImplementation(() => {});
    list.bindAuftragsbestaetigungEvents();

    document.querySelector('.verknuepfung-chip').click();
    const aktion = document.querySelector('.verknuepfung-popover .verknuepfung-popover__aktion');
    expect(aktion).not.toBeNull();
    aktion.click();

    expect(open).toHaveBeenCalledWith('a1');
    expect(document.querySelector('.verknuepfung-popover')).toBeNull();
    list.unbindAuftragsbestaetigungEvents();
  });

  it('nach dem Speichern wird nur die Zelle neu gezeichnet', () => {
    const list = createList();
    mountListe(list, [auftrag()]);
    const zeile = document.querySelector('tr[data-id="a1"]');
    const netto = zeile.querySelector('td.col-netto');

    list.onAuftragsbestaetigungenGespeichert('a1', [ab('d1', 'AB.pdf')]);

    expect(document.querySelector('tr[data-id="a1"]')).toBe(zeile);
    expect(zeile.querySelector('td.col-netto')).toBe(netto);
    expect(zeile.querySelector('td.col-auftragsbestaetigungen').textContent).toContain('AB.pdf');
    expect(list._auftragRows[0].auftragsbestaetigungen).toHaveLength(1);
  });

  it('ohne Upload-Recht öffnet sich kein Drawer', () => {
    rolle({ intern: false, admin: false });
    const list = createList();
    list._auftragRows = [auftrag()];
    list.openAuftragsbestaetigungDrawer('a1');
    expect(document.getElementById('auftragsbestaetigung-drawer')).toBeNull();
  });
});
