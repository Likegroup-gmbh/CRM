import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getVisibleWorkflowTabs, resolveInitialWorkflowTab } from '../modules/kampagne/KampagneDetailWorkflow.js';
import { mountRechnungenPane } from '../modules/rechnungen-tab/rechnungenPane.js';
import { ladeRechnungen } from '../modules/rechnungen-tab/rechnungenLaden.js';
import { darfRechnungenSehen } from '../modules/rechnungen-tab/rechnungenRecht.js';

const ROLLEN = ['isAdmin', 'isKunde', 'isGast', 'canViewPage', 'canSeePricing'];
const gesichert = {};
const tabIds = () => getVisibleWorkflowTabs().map(t => t.id);

function rolle({ admin = false, kunde = false, gast = false } = {}) {
  window.isAdmin = () => admin;
  window.isKunde = () => kunde;
  window.isGast = () => gast;
  window.canViewPage = () => true;
  window.canSeePricing = () => admin;
}

function zaehlendeDb() {
  const db = { aufrufe: 0 };
  db.from = vi.fn(() => {
    db.aufrufe++;
    throw new Error('darf nicht abgefragt werden');
  });
  return db;
}

describe('Rechnungen: Kunden und Gäste sehen nichts', () => {
  beforeEach(() => {
    ROLLEN.forEach(k => { gesichert[k] = window[k]; });
    window.history.replaceState(null, '', '/produktion/p1');
    document.body.innerHTML = '<div class="workflow-pane" id="workflow-pane-rechnungen"></div>';
  });

  afterEach(() => {
    ROLLEN.forEach(k => { window[k] = gesichert[k]; });
    window.history.replaceState(null, '', '/');
    document.body.innerHTML = '';
  });

  it('steht für interne Rollen zwischen Videos und Auswertung', () => {
    rolle({ admin: true });
    const ids = tabIds();
    expect(ids.indexOf('rechnungen')).toBe(ids.indexOf('videos') + 1);
    expect(ids.indexOf('auswertung')).toBe(ids.indexOf('rechnungen') + 1);
  });

  it('fehlt für Kunden, auch wenn alle Seitenrechte gesetzt sind', () => {
    rolle({ kunde: true });
    expect(tabIds()).not.toContain('rechnungen');
    expect(darfRechnungenSehen()).toBe(false);
  });

  it('fehlt für Gäste', () => {
    rolle({ gast: true });
    expect(tabIds()).not.toContain('rechnungen');
  });

  it('bleibt zu, solange das Rechtesystem nicht geladen ist', () => {
    rolle({ admin: true });
    delete window.isKunde;
    expect(tabIds()).not.toContain('rechnungen');
    expect(darfRechnungenSehen()).toBe(false);
  });

  it('Kunde mit ?tab=rechnungen landet auf dem Standard-Tab', () => {
    rolle({ kunde: true });
    window.history.replaceState(null, '', '/produktion/p1?tab=rechnungen');
    expect(resolveInitialWorkflowTab()).not.toBe('rechnungen');
  });

  it('der Pane-Mount leert für Kunden und fragt nichts ab', async () => {
    rolle({ kunde: true });
    const db = zaehlendeDb();
    const vorher = window.supabase;
    window.supabase = db;
    const pane = document.getElementById('workflow-pane-rechnungen');
    pane.innerHTML = '<p>Altlast</p>';
    try {
      await mountRechnungenPane({ produktionId: 'p1', linien: [] });
    } finally {
      window.supabase = vorher;
    }
    expect(pane.innerHTML).toBe('');
    expect(db.aufrufe).toBe(0);
  });

  it('der Loader wirft für Kunden vor der ersten Abfrage', async () => {
    rolle({ kunde: true });
    const db = zaehlendeDb();
    await expect(ladeRechnungen({ produktionId: 'p1', linien: [] }, db)).rejects.toThrow('Keine Berechtigung');
    expect(db.aufrufe).toBe(0);
  });
});
