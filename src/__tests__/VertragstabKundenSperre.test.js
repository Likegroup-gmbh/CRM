import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getVisibleWorkflowTabs } from '../modules/kampagne/KampagneDetailWorkflow.js';
import { renderVertraegePane, createKampagneVertragListAdapter } from '../modules/kampagne/KampagneDetailVertraege.js';
import { loadKampagneVertraege } from '../modules/kampagne/kampagneVertraegeLoader.js';
import { vertragEkSichtbar, vertragstabErlaubt } from '../modules/kampagne/vertragTabZugriff.js';

const vertrag = {
  id: 'v-1', name: 'UGC Max', typ: 'UGC', is_draft: false, status: 'unterschrieben', created_at: '2026-01-01',
  anzahl_videos: 2, verguetung_netto: 987.65,
  datei_url: 'https://geheim.example/vertrag.pdf',
  dropbox_file_url: 'https://geheim.example/unterschrieben.pdf',
  unterschriebener_vertrag_url: 'https://geheim.example/signed.pdf'
};

const tabIds = () => getVisibleWorkflowTabs().map((t) => t.id);

function alsTeam() {
  window.isKunde = () => false;
  window.isGast = () => false;
  window.isAdmin = () => false;
  window.isInternal = () => true;
  window.canSeePricing = () => true;
  window.canBulkDelete = () => false;
  window.canViewPage = () => true;
  window.currentUser = { permissions: { vertraege: { can_edit: true } } };
  window.validatorSystem = { sanitizeHtml: (s) => s };
}

function alsKunde() {
  alsTeam();
  window.isKunde = () => true;
  window.isInternal = () => false;
  window.canSeePricing = () => false;
  // Selbst mit freigeschaltetem Seiten-Recht darf der Kunde nichts sehen
  window.canViewPage = () => true;
  window.currentUser = { permissions: { vertraege: { can_view: true, can_edit: true } } };
}

beforeEach(() => alsTeam());

afterEach(() => {
  for (const key of ['isKunde', 'isGast', 'isAdmin', 'isInternal', 'canSeePricing', 'canBulkDelete', 'canViewPage', 'currentUser', 'validatorSystem']) {
    delete window[key];
  }
  document.body.innerHTML = '';
});

describe('Tab Verträge: wer ihn sieht', () => {
  it('zeigt ihn dem Team', () => {
    expect(tabIds()).toContain('vertraege');
  });

  it('versteckt ihn vor Kunden, auch wenn ihnen das Seiten-Recht freigeschaltet wurde', () => {
    alsKunde();
    expect(tabIds()).not.toContain('vertraege');
  });

  it('versteckt ihn vor Gästen, die als Kunden zählen', () => {
    alsKunde();
    window.isGast = () => true;
    expect(tabIds()).not.toContain('vertraege');
  });
});

describe('Tab Verträge: Zugriffsregeln', () => {
  it('lässt Kunden nie in den Tab, EK sieht nur, wer Preise sehen darf', () => {
    expect(vertragstabErlaubt({ isKunde: false })).toBe(true);
    expect(vertragEkSichtbar({ isKunde: false })).toBe(true);

    expect(vertragstabErlaubt({ isKunde: true })).toBe(false);
    expect(vertragEkSichtbar({ isKunde: true })).toBe(false);

    window.canSeePricing = () => false;
    expect(vertragstabErlaubt({ isKunde: false })).toBe(true);
    expect(vertragEkSichtbar({ isKunde: false })).toBe(false);
  });

  it('sperrt über die Rolle, auch wenn das Detail-Objekt isKunde noch nicht kennt', () => {
    alsKunde();
    expect(vertragstabErlaubt({})).toBe(false);
    expect(vertragEkSichtbar({ isKunde: false })).toBe(false);
  });
});

describe('Tab Verträge: Kunde bekommt nichts, selbst wenn der Pane direkt aufgerufen wird', () => {
  it('rendert weder Tabelle noch Preis noch Dateilink, auch bei bereits geladenen Daten', async () => {
    alsKunde();
    const html = await renderVertraegePane({
      isKunde: true, kampagneId: 'k1', _workflowData: { vertraege: [vertrag] }
    });

    expect(html).not.toContain('<table');
    expect(html).not.toContain('data-vertrag-id');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('geheim.example');
    expect(html).not.toContain('987');
    expect(html).not.toContain('EK');
  });

  it('rendert auch dann nichts, wenn nur die Rolle Kunde ist und das Detail es nicht weiß', async () => {
    alsKunde();
    const html = await renderVertraegePane({ kampagneId: 'k1', _workflowData: { vertraege: [vertrag] } });
    expect(html).not.toContain('geheim.example');
    expect(html).not.toContain('987');
  });

  it('fragt die Datenbank gar nicht erst', async () => {
    alsKunde();
    const from = vi.fn();
    const rows = await loadKampagneVertraege({ isKunde: true, kampagneId: 'k1', produktionId: 'p1', linien: [] }, { from });
    expect(rows).toEqual([]);
    expect(from).not.toHaveBeenCalled();
  });

  it('öffnet über den Adapter keine Datei', () => {
    alsKunde();
    const oeffnen = vi.spyOn(window, 'open').mockImplementation(() => null);
    const adapter = createKampagneVertragListAdapter({ isKunde: true, _workflowData: { vertraege: [vertrag] } });
    adapter.downloadVertrag('v-1');
    expect(oeffnen).not.toHaveBeenCalled();
    oeffnen.mockRestore();
  });
});

describe('Tab Verträge: EK wird nur dem Team geladen', () => {
  function aufzeichnenderClient() {
    const selects = [];
    const antworten = { kooperationen: [], vertraege: [], vertrag_kooperation: [] };
    return {
      selects,
      from(tabelle) {
        const api = {
          select(spalten) { selects.push({ tabelle, spalten }); return api; },
          eq() { return api; },
          in() { return api; },
          or() { return api; },
          order() { return api; },
          then(resolve, reject) { return Promise.resolve({ data: antworten[tabelle] || [], error: null }).then(resolve, reject); }
        };
        return api;
      }
    };
  }

  const detail = { isKunde: false, kampagneId: 'k1', produktionId: 'p1', linien: [] };
  const vertragSelects = (db) => db.selects.filter((s) => s.tabelle === 'vertraege').map((s) => s.spalten);

  it('fragt verguetung_netto mit Preis-Sicht ab', async () => {
    const db = aufzeichnenderClient();
    await loadKampagneVertraege(detail, db);
    expect(vertragSelects(db).length).toBeGreaterThan(0);
    for (const spalten of vertragSelects(db)) expect(spalten).toContain('verguetung_netto');
  });

  it('fragt verguetung_netto ohne Preis-Sicht nie ab', async () => {
    window.canSeePricing = () => false;
    const db = aufzeichnenderClient();
    await loadKampagneVertraege(detail, db);
    expect(vertragSelects(db).length).toBeGreaterThan(0);
    for (const spalten of vertragSelects(db)) expect(spalten).not.toContain('verguetung_netto');
  });
});
